const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workdayDesktop', {
  settings: () => ipcRenderer.invoke('workday:settings'),
  sources: () => ipcRenderer.invoke('workday:sources'),
  beginCapture: (id) => ipcRenderer.invoke('workday:begin-capture', id),
  endCapture: () => ipcRenderer.invoke('workday:end-capture'),
  save: (bytes, name, format) => ipcRenderer.invoke('workday:save', bytes, name, format),
  readScreenshot: () => ipcRenderer.invoke('workday:read-screenshot'),
  copy: (bytes) => ipcRenderer.invoke('workday:copy', bytes),
  onCaptureShortcut: (callback) => {
    ipcRenderer.on('workday:hotkey', () => callback());
  },
});
