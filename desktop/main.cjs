const {
  app, BrowserWindow, ClipboardItem, clipboard, dialog, ipcMain, nativeImage,
} = require('electron');
const { writeFile } = require('node:fs/promises');
const path = require('node:path');

let window;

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
  window.webContents.session.setPermissionCheckHandler(() => false);
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.on('closed', () => { window = undefined; });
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
    if (!window) createWindow();
    window.show();
  });
  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => { if (!window) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
