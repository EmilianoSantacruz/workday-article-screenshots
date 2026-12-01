const {
  app, BrowserWindow, ClipboardItem, clipboard, desktopCapturer, dialog, globalShortcut,
  ipcMain, nativeImage, systemPreferences,
} = require('electron');
const { writeFile } = require('node:fs/promises');
const path = require('node:path');

const hotkey = 'CommandOrControl+Shift+8';
let window;
let hotkeyAvailable = false;
let captureSources = new Map();
let pendingCapture;

function createWindow() {
  window = new BrowserWindow({
    width: 1336,
    height: 900,
    minWidth: 770,
    minHeight: 650,
    backgroundColor: '#f4f4f4',
    title: 'BYU Workday Capture',
    icon: path.join(__dirname, '..', 'web', 'mark.png'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  const editor = window;
  const session = editor.webContents.session;
  const permitted = (contents, permission) => (
    contents === editor.webContents && permission === 'display-capture' && pendingCapture?.editor === editor
  );
  session.setPermissionCheckHandler((contents, permission) => permitted(contents, permission));
  session.setPermissionRequestHandler((contents, permission, callback, details) => {
    callback(Boolean(permitted(contents, permission) && details.mediaTypes?.length === 1 && details.mediaTypes[0] === 'video'));
  });
  session.setDisplayMediaRequestHandler((request, callback) => {
    const capture = pendingCapture;
    if (!capture || capture.editor !== editor || capture.used || !request.userGesture
      || request.frame !== editor.webContents.mainFrame || !request.videoRequested || request.audioRequested) {
      callback({});
      return;
    }
    capture.used = true;
    editor.webContents.setBackgroundThrottling(false);
    editor.hide();
    // Wait for the window manager to remove the editor from the captured display.
    setTimeout(() => {
      if (request.frame) callback(pendingCapture === capture ? { video: capture.source } : {});
    }, 250);
  });
  editor.webContents.on('render-process-gone', endCapture);
  window.on('closed', () => {
    endCapture();
    captureSources = new Map();
    window = undefined;
  });
  window.loadFile(path.join(__dirname, '..', 'web', 'index.html'));
}

function handle(channel, action) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) {
      throw new Error('Access denied.');
    }
    return action(...args);
  });
}

function checkScreenPermission() {
  if (process.platform !== 'darwin') return;
  const status = systemPreferences.getMediaAccessStatus('screen');
  if (status === 'denied' || status === 'restricted') {
    throw new Error('On macOS, allow BYU Workday Capture in System Settings → Privacy & Security → Screen Recording, then reopen the app.');
  }
}

handle('workday:settings', () => ({ hotkeyAvailable }));
handle('workday:sources', async () => {
  checkScreenPermission();
  const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 320, height: 200 } });
  if (!window) return [];
  captureSources = new Map(sources.map((source) => [source.id, source]));
  return sources.map((source) => ({
    id: source.id,
    name: source.name,
    thumbnail: source.thumbnail.isEmpty() ? null : source.thumbnail.toDataURL(),
  }));
});

handle('workday:begin-capture', (id) => {
  if (pendingCapture) throw new Error('A capture is already in progress.');
  checkScreenPermission();
  const source = captureSources.get(id);
  if (!source) throw new Error('The display is no longer available.');
  captureSources.clear();
  pendingCapture = { editor: window, source, timer: setTimeout(endCapture, 15000), used: false };
});

function endCapture() {
  if (!pendingCapture) return;
  const { editor, timer, used } = pendingCapture;
  pendingCapture = undefined;
  clearTimeout(timer);
  if (used && !editor.isDestroyed()) {
    editor.webContents.setBackgroundThrottling(true);
    editor.show();
  }
}
handle('workday:end-capture', endCapture);

function readPng(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength > 128 * 1024 * 1024) {
    throw new Error('The PNG exceeds the export limit or is invalid.');
  }
  const png = Buffer.from(bytes);
  const image = nativeImage.createFromBuffer(png);
  if (image.isEmpty()) throw new Error('Could not prepare the PNG.');
  return png;
}

handle('workday:copy', (bytes) => {
  const png = new Blob([readPng(bytes)], { type: 'image/png' });
  return clipboard.write([new ClipboardItem({ 'image/png': png })]);
});
handle('workday:read-screenshot', async () => {
  const item = (await clipboard.read()).find(({ types }) => types.includes('image/png'));
  if (!item) return null;
  const png = await item.getType('image/png');
  if (png.size > 128 * 1024 * 1024) throw new Error('The clipboard image is too large.');
  return new Uint8Array(await png.arrayBuffer());
});

const formats = {
  png: { label: 'PNG', signature: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) },
  jpg: { label: 'JPEG', signature: Buffer.from([255, 216, 255]) },
  webp: { label: 'WebP', signature: Buffer.from('RIFF') },
  pdf: { label: 'PDF', signature: Buffer.from('%PDF-') },
  svg: { label: 'SVG', signature: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"') },
};

handle('workday:save', async (bytes, name, format = 'png') => {
  if (!Object.hasOwn(formats, format) || !(bytes instanceof Uint8Array) || bytes.byteLength > 128 * 1024 * 1024) {
    throw new Error('The export exceeds the size limit or has an invalid format.');
  }
  const chosen = formats[format];
  const data = Buffer.from(bytes);
  if (!data.subarray(0, chosen.signature.length).equals(chosen.signature)
    || (format === 'webp' && data.toString('ascii', 8, 12) !== 'WEBP')) {
    throw new Error('Could not prepare the selected export format.');
  }
  const extension = '.' + format;
  const sanitized = typeof name === 'string' ? name.replace(/[^\p{L}\p{N} _.-]/gu, '_') : 'screenshot';
  const base = sanitized.replace(/\.[a-z]+$/i, '').slice(0, 105) + extension;
  const result = await dialog.showSaveDialog(window, {
    defaultPath: path.join(app.getPath('downloads'), base),
    filters: [{ name: chosen.label, extensions: [format] }],
  });
  if (result.canceled) return false;
  const destination = result.filePath.toLowerCase().endsWith(extension) ? result.filePath : result.filePath + extension;
  await writeFile(destination, data);
  return true;
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (pendingCapture) return;
    if (!window) createWindow();
    window.show();
  });
  app.whenReady().then(() => {
    hotkeyAvailable = globalShortcut.register(hotkey, () => {
      if (pendingCapture) return;
      if (!window) createWindow();
      window.show();
      if (window.webContents.isLoadingMainFrame()) {
        const contents = window.webContents;
        contents.once('did-finish-load', () => contents.send('workday:hotkey'));
      } else {
        window.webContents.send('workday:hotkey');
      }
    });
    createWindow();
    app.on('activate', () => { if (!window) createWindow(); });
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
