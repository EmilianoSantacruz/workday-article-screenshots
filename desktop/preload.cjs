const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('workdayDesktop', {
  save: (bytes, name, format) => ipcRenderer.invoke('workday:save', bytes, name, format),
  readScreenshot: () => ipcRenderer.invoke('workday:read-screenshot'),
  copy: (bytes) => ipcRenderer.invoke('workday:copy', bytes),
});
