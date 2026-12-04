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
  },
  showDemoDevice(id) {
    ipcRenderer.send('bubby:demo-device', id);
  },
  setDemoRoomOpen(open) {
    ipcRenderer.send('bubby:demo-room', open);
  },
  onDemoRoomOpen(callback) {
    ipcRenderer.on('bubby:open-room', (_event, destination) => callback(destination));
  },
  companionAction(action, data) {
    ipcRenderer.send('bubby:desktop-companion', action, data);
  },
  onCompanionMotion(callback) {
    ipcRenderer.on('bubby:desktop-motion', (_event, motion) => callback(motion));
  },
  setCompanionAccessories(choices) {
    ipcRenderer.send('bubby:wear-accessories',choices);
  },
  onCompanionAccessories(callback) {
    ipcRenderer.on('bubby:companion-accessories',(_event,choices) => callback(choices));
  },
  onVoiceState(callback) {
    ipcRenderer.on('bubby:voice-state', (_event, state) => callback(state));
  }
});
