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
  mods: {
    info: () => ipcRenderer.invoke('mods:info'),
    list: () => ipcRenderer.invoke('mods:list'),
    recommended: () => ipcRenderer.invoke('mods:recommended'),
    search: (q) => ipcRenderer.invoke('mods:search', q),
    install: (id) => ipcRenderer.invoke('mods:install', id),
    toggle: (file) => ipcRenderer.invoke('mods:toggle', file),
    remove: (file) => ipcRenderer.invoke('mods:remove', file),
    addFiles: () => ipcRenderer.invoke('mods:add-files'),
    openFolder: () => ipcRenderer.invoke('mods:open-folder'),
  },
  on: (channel, cb) => {
    if (['log', 'progress', 'game-state'].includes(channel)) ipcRenderer.on(channel, (_e, data) => cb(data));
  },
});
