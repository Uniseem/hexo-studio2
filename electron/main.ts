import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { getCommandResult } from './services/command'
import {
  commitAndPush,
  createGitHubRepo,
  detectProject,
  initializeProject,
  pullFromOrigin,
  setOriginRemote,
  writePagesWorkflow
} from './services/hexoGit'
import { readSettings, rememberProject, updateSettings, writeSettings } from './services/settings'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1220,
    height: 820,
    minWidth: 980,
    minHeight: 680,
    title: 'Hexo Studio 2',
    backgroundColor: '#f6f5ef',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  if (process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL)
    win.webContents.openDevTools({ mode: 'detach' })
  } else {
    void win.loadURL(pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).toString())
  }
}

function toErrorResponse(error: unknown) {
  const result = getCommandResult(error)
  return {
    ok: false,
    message: error instanceof Error ? error.message : 'Operation failed.',
    details: [result?.stderr, result?.stdout].filter(Boolean)
  }
}

app.whenReady().then(() => {
  ipcMain.handle('settings:get', () => readSettings())

  ipcMain.handle('settings:save', (_event, payload) => {
    return writeSettings(payload)
  })

  ipcMain.handle('dialog:select-blog-directory', async () => {
    const result = await dialog.showOpenDialog({
      title: '选择 Hexo 博客目录',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    const next = rememberProject(result.filePaths[0])
    return { path: result.filePaths[0], settings: next }
  })

  ipcMain.handle('project:detect', async (_event, blogPath: string) => {
    try {
      if (blogPath) rememberProject(blogPath)
      return await detectProject(blogPath)
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('project:initialize', async (_event, payload) => {
    try {
      const result = await initializeProject(payload)
      if (payload?.blogPath) rememberProject(payload.blogPath)
      return result
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('git:set-origin', async (_event, payload) => {
    try {
      const result = await setOriginRemote(payload.blogPath, payload.remoteUrl)
      updateSettings({ github: { ...readSettings().github, remoteUrl: payload.remoteUrl } })
      return result
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('git:commit-and-push', async (_event, payload) => {
    try {
      return await commitAndPush(payload.blogPath, payload.message)
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('git:pull', async (_event, blogPath: string) => {
    try {
      return await pullFromOrigin(blogPath)
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('github:create-repo', async (_event, payload) => {
    try {
      const result = await createGitHubRepo(payload)
      updateSettings({
        github: {
          owner: payload.owner,
          repo: payload.repo,
          visibility: payload.visibility,
          remoteUrl: `https://github.com/${payload.owner}/${payload.repo}.git`
        }
      })
      return result
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('github:write-pages-workflow', async (_event, blogPath: string) => {
    try {
      return await writePagesWorkflow(blogPath)
    } catch (error) {
      return toErrorResponse(error)
    }
  })

  ipcMain.handle('shell:open-external', async (_event, url: string) => {
    await shell.openExternal(url)
    return true
  })

  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
