const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bubbyDesktop', {
  onPointer(callback) {
    const listener = (_event, position) => callback(position);
    ipcRenderer.on('bubby:pointer', listener);
    return () => ipcRenderer.removeListener('bubby:pointer', listener);
  },
  setInteractiveBounds(bounds) {
    ipcRenderer.send('bubby:bounds', bounds);
  },
  showDashboard() {
    ipcRenderer.send('bubby:dashboard');
  }
});
