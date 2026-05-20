import { contextBridge, ipcRenderer } from 'electron'

const api = {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (payload: unknown) => ipcRenderer.invoke('settings:save', payload),
  selectBlogDirectory: () => ipcRenderer.invoke('dialog:select-blog-directory'),
  detectProject: (blogPath: string) => ipcRenderer.invoke('project:detect', blogPath),
  initializeProject: (payload: unknown) => ipcRenderer.invoke('project:initialize', payload),
  setOriginRemote: (payload: unknown) => ipcRenderer.invoke('git:set-origin', payload),
  commitAndPush: (payload: unknown) => ipcRenderer.invoke('git:commit-and-push', payload),
  pullFromOrigin: (blogPath: string) => ipcRenderer.invoke('git:pull', blogPath),
  createGitHubRepo: (payload: unknown) => ipcRenderer.invoke('github:create-repo', payload),
  writePagesWorkflow: (blogPath: string) => ipcRenderer.invoke('github:write-pages-workflow', blogPath),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url)
}

contextBridge.exposeInMainWorld('hexoStudio', api)
