import { contextBridge, ipcRenderer } from 'electron'

export type OpenedFile = { path: string; name: string; text: string }

const vimfs = {
  open: (): Promise<OpenedFile | null> => ipcRenderer.invoke('file:open'),
  read: (path: string): Promise<OpenedFile> => ipcRenderer.invoke('file:read', path),
  save: (path: string | null, text: string): Promise<{ path: string; name: string }> => ipcRenderer.invoke('file:save', path, text),
  close: () => ipcRenderer.send('app:close'),
}

export type VimFs = typeof vimfs

contextBridge.exposeInMainWorld('vimfs', vimfs)
