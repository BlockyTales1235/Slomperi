const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('orla', {
  window: (action) => ipcRenderer.send('window', action),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  versions: () => ipcRenderer.invoke('versions'),
  openFolder: () => ipcRenderer.invoke('open-folder'),
  restore: () => ipcRenderer.invoke('account:restore'),
  login: () => ipcRenderer.invoke('account:login'),
  logout: () => ipcRenderer.invoke('account:logout'),
  launch: () => ipcRenderer.invoke('launch'),
  on: (channel, cb) => {
    if (['log', 'progress', 'game-state'].includes(channel)) ipcRenderer.on(channel, (_e, data) => cb(data));
  },
});
