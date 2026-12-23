import { contextBridge, ipcRenderer } from 'electron';
import { type ConnectBridge, type ConnectChoice, type ConnectResult, type ConnectState, IPC } from '../shell/bridge.ts';

/** Preload script of the connection window (app://shell/connect.html). */
const bridge: ConnectBridge = {
  state: () => ipcRenderer.invoke(IPC.connectState) as Promise<ConnectState>,
  save: (choice: ConnectChoice) => ipcRenderer.invoke(IPC.connectSave, choice) as Promise<ConnectResult>,
  cancel: () => ipcRenderer.send(IPC.connectCancel),
};
contextBridge.exposeInMainWorld('guildConnect', bridge);
