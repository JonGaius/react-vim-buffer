import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

function createWindow() {
  const win = new BrowserWindow({
    width: 960,
    height: 640,
    backgroundColor: '#282a36',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: here('./preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL)
  else win.loadFile(here('../dist/index.html'))
}

// ───────── file access, only through these four calls
ipcMain.handle('file:open', async (e) => {
  const win = BrowserWindow.fromWebContents(e.sender)!
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'] })
  if (r.canceled || !r.filePaths[0]) return null
  const path = r.filePaths[0]
  return { path, name: basename(path), text: await readFile(path, 'utf8') }
})

ipcMain.handle('file:read', async (_e, path: string) => ({ path, name: basename(path), text: await readFile(path, 'utf8') }))

ipcMain.handle('file:save', async (e, path: string | null, text: string) => {
  let target = path
  if (!target) {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showSaveDialog(win, {})
    if (r.canceled || !r.filePath) throw new Error('save cancelled')
    target = r.filePath
  }
  await writeFile(target, text, 'utf8')
  return { path: target, name: basename(target) }
})

ipcMain.on('app:close', (e) => BrowserWindow.fromWebContents(e.sender)?.close())

app.whenReady().then(createWindow)
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
