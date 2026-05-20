export interface GitChange {
  status: string
  file: string
}

export interface ProjectState {
  path: string
  exists: boolean
  isGit: boolean
  isHexo: boolean
  branch: string
  remote: string
  clean: boolean
  ahead: number
  behind: number
  changes: GitChange[]
  lastCommit: string
}

export interface OperationResult {
  ok: boolean
  message: string
  details: string[]
  state?: ProjectState
}

export interface GitHubSettings {
  owner: string
  repo: string
  visibility: 'public' | 'private'
  remoteUrl: string
}

export interface Settings {
  currentPath: string
  recentPaths: string[]
  github: GitHubSettings
}

export interface InitPayload {
  blogPath: string
  mode: 'new' | 'clone'
  cloneUrl?: string
  branch: string
  installDependencies: boolean
  gitUser?: string
  gitEmail?: string
}

declare global {
  interface Window {
    hexoStudio: {
      getSettings: () => Promise<Settings>
      saveSettings: (payload: Settings) => Promise<Settings>
      selectBlogDirectory: () => Promise<{ path: string; settings: Settings } | null>
      detectProject: (blogPath: string) => Promise<ProjectState | OperationResult>
      initializeProject: (payload: InitPayload) => Promise<OperationResult>
      setOriginRemote: (payload: { blogPath: string; remoteUrl: string }) => Promise<OperationResult>
      commitAndPush: (payload: { blogPath: string; message: string }) => Promise<OperationResult>
      pullFromOrigin: (blogPath: string) => Promise<OperationResult>
      createGitHubRepo: (payload: {
        blogPath: string
        owner: string
        repo: string
        visibility: 'public' | 'private'
        pushAfterCreate: boolean
      }) => Promise<OperationResult>
      writePagesWorkflow: (blogPath: string) => Promise<OperationResult>
      openExternal: (url: string) => Promise<boolean>
    }
  }
}
