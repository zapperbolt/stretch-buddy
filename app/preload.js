// The only bridge between the page and the app. The page checks for window.stretchApi;
// in a normal browser it is missing and the page runs as the plain demo.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('stretchApi', {
  show: () => ipcRenderer.send('show'),
  hide: () => ipcRenderer.send('hide'),
  mouse: overCard => ipcRenderer.send('mouse', !!overCard),
  status: s => ipcRenderer.send('status', s),
  icon: dataUrl => ipcRenderer.send('icon', String(dataUrl)),
  command: cmd => ipcRenderer.send('command', String(cmd)),
  onCommand: fn => ipcRenderer.on('command', (_e, cmd) => fn(cmd)),
  onStatus: fn => ipcRenderer.on('status', (_e, s) => fn(s)),
});
