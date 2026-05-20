import { app } from 'electron'
import fs from 'node:fs'
import path from 'node:path'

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

const defaultSettings: Settings = {
  currentPath: '',
  recentPaths: [],
  github: {
    owner: 'FengYuchen1314',
    repo: '',
    visibility: 'public',
    remoteUrl: ''
  }
}

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

export function readSettings(): Settings {
  try {
    const file = settingsPath()
    if (!fs.existsSync(file)) return defaultSettings
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<Settings>
    return {
      ...defaultSettings,
      ...parsed,
      github: {
        ...defaultSettings.github,
        ...(parsed.github || {})
      }
    }
  } catch {
    return defaultSettings
  }
}

export function writeSettings(next: Settings): Settings {
  const file = settingsPath()
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(next, null, 2), 'utf8')
  return next
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const current = readSettings()
  return writeSettings({
    ...current,
    ...patch,
    github: {
      ...current.github,
      ...(patch.github || {})
    }
  })
}

export function rememberProject(projectPath: string): Settings {
  const current = readSettings()
  const recentPaths = [projectPath, ...current.recentPaths.filter(item => item !== projectPath)].slice(0, 8)
  return writeSettings({ ...current, currentPath: projectPath, recentPaths })
}
