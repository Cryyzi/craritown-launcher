const { contextBridge, ipcRenderer } = require('electron');

const on = (channel) => (cb) => {
  const listener = (_e, data) => cb(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('launcher', {
  state: () => ipcRenderer.invoke('state'),
  manifest: () => ipcRenderer.invoke('manifest'),
  serverStatus: () => ipcRenderer.invoke('serverStatus'),
  login: () => ipcRenderer.invoke('login'),
  logout: () => ipcRenderer.invoke('logout'),
  play: (opts) => ipcRenderer.invoke('play', opts),
  setSetting: (k, v) => ipcRenderer.invoke('setSetting', k, v),
  openLink: (url) => ipcRenderer.invoke('openLink', url),
  openFolder: (which) => ipcRenderer.invoke('openFolder', which),
  installUpdate: () => ipcRenderer.invoke('installUpdate'),
  radioState: () => ipcRenderer.invoke('radioState'),
  radioStart: () => ipcRenderer.invoke('radioStart'),
  radioStop: () => ipcRenderer.invoke('radioStop'),
  radioSelect: (id) => ipcRenderer.invoke('radioSelect', id),
  onRadioFrame: on('radioFrame'),
  radioSave: (setup) => ipcRenderer.invoke('radioSave', setup),
  radioForget: () => ipcRenderer.invoke('radioForget'),
  onRadioApplied: on('radioApplied'),
  onProgress: on('progress'),
  onError: on('error'),
  onAccount: on('account'),
  onLauncherUpdate: on('launcherUpdate'),
});
