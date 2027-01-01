const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desk', {
  ready: () => ipcRenderer.send('app:ready'),
  grab: (x, y) => ipcRenderer.send('win:grab', x, y),
  drag: (x, y) => ipcRenderer.send('win:drag', x, y),
  release: () => ipcRenderer.send('win:release'),
  getSidebar: () => ipcRenderer.invoke('win:getSidebar'),
  setSidebar: (open) => ipcRenderer.invoke('win:setSidebar', !!open),
  setIgnoreMouse: (on) => ipcRenderer.send('win:ignoreMouse', !!on),
  getVersion: () => ipcRenderer.invoke('app:version'),
  isPinned: () => ipcRenderer.invoke('win:isPinned'),
  togglePin: () => ipcRenderer.invoke('win:togglePin'),
  isAutoStart: () => ipcRenderer.invoke('app:isAutoStart'),
  toggleAutoStart: () => ipcRenderer.invoke('app:toggleAutoStart'),
  update: () => ipcRenderer.invoke('app:update'),
  getPendingUpdate: () => ipcRenderer.invoke('app:pendingUpdate'),
  onUpdateAvailable: (fn) => ipcRenderer.on('app:updateAvailable', (_e, info) => fn(info)),
  onUpdateStatus: (fn) => ipcRenderer.on('app:updateStatus', (_e, s) => fn(s)),
  quit: () => ipcRenderer.send('app:quit'),
  copy: (text) => ipcRenderer.invoke('app:copy', text),
});
