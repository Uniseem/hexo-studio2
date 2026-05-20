import fs from 'node:fs'
import path from 'node:path'
import { runCommand } from './command'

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

export interface InitPayload {
  blogPath: string
  mode: 'new' | 'clone'
  cloneUrl?: string
  branch: string
  installDependencies: boolean
  gitUser?: string
  gitEmail?: string
}

const gitignoreLines = [
  'node_modules/',
  'public/',
  '.deploy_git/',
  'db.json',
  'db.json.bak',
  '.DS_Store',
  'Thumbs.db',
  '*.log'
]

function exists(targetPath: string): boolean {
  return fs.existsSync(targetPath)
}

function isDirectoryEmpty(targetPath: string): boolean {
  if (!exists(targetPath)) return true
  return fs.readdirSync(targetPath).filter(item => item !== '.DS_Store' && item !== 'Thumbs.db').length === 0
}

function ensureDirectory(targetPath: string): void {
  fs.mkdirSync(targetPath, { recursive: true })
}

function readJson(filePath: string): Record<string, unknown> | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
}

export function isHexoProject(blogPath: string): boolean {
  const pkg = readJson(path.join(blogPath, 'package.json'))
  const deps = {
    ...((pkg?.dependencies as Record<string, unknown>) || {}),
    ...((pkg?.devDependencies as Record<string, unknown>) || {})
  }
  return Boolean(deps.hexo || exists(path.join(blogPath, '_config.yml')))
}

async function commandOrEmpty(command: string, args: string[], cwd: string): Promise<string> {
  try {
    const result = await runCommand(command, args, { cwd, timeoutMs: 30_000 })
    return result.stdout.trim()
  } catch {
    return ''
  }
}

async function ensureGitignore(blogPath: string): Promise<void> {
  const target = path.join(blogPath, '.gitignore')
  const current = exists(target) ? fs.readFileSync(target, 'utf8') : ''
  const currentLines = new Set(current.split(/\r?\n/).map(line => line.trim()).filter(Boolean))
  const missing = gitignoreLines.filter(line => !currentLines.has(line))
  if (missing.length === 0) return
  const next = [current.trim(), ...missing].filter(Boolean).join('\n') + '\n'
  fs.writeFileSync(target, next, 'utf8')
}

async function ensureGitRepo(blogPath: string, branch: string): Promise<string[]> {
  const details: string[] = []
  if (!exists(path.join(blogPath, '.git'))) {
    try {
      await runCommand('git', ['init', '-b', branch || 'main'], { cwd: blogPath, timeoutMs: 30_000 })
    } catch {
      await runCommand('git', ['init'], { cwd: blogPath, timeoutMs: 30_000 })
      await runCommand('git', ['checkout', '-B', branch || 'main'], { cwd: blogPath, timeoutMs: 30_000 })
    }
    details.push(`Initialized Git repository on ${branch || 'main'}.`)
  }
  return details
}

async function hasCommits(blogPath: string): Promise<boolean> {
  try {
    await runCommand('git', ['rev-parse', '--verify', 'HEAD'], { cwd: blogPath, timeoutMs: 20_000 })
    return true
  } catch {
    return false
  }
}

async function commitIfNeeded(blogPath: string, message: string): Promise<string[]> {
  const status = await commandOrEmpty('git', ['status', '--porcelain=v1'], blogPath)
  if (!status) return ['No source changes to commit.']
  await runCommand('git', ['add', '-A'], { cwd: blogPath, timeoutMs: 60_000 })
  await runCommand('git', ['commit', '-m', message], { cwd: blogPath, timeoutMs: 120_000 })
  return [`Committed changes: ${message}`]
}

export async function detectProject(blogPath: string): Promise<ProjectState> {
  const state: ProjectState = {
    path: blogPath,
    exists: exists(blogPath),
    isGit: false,
    isHexo: false,
    branch: '',
    remote: '',
    clean: true,
    ahead: 0,
    behind: 0,
    changes: [],
    lastCommit: ''
  }

  if (!state.exists) return state

  state.isGit = exists(path.join(blogPath, '.git'))
  state.isHexo = isHexoProject(blogPath)

  if (!state.isGit) return state

  const branchOutput = await commandOrEmpty('git', ['status', '--short', '--branch'], blogPath)
  const lines = branchOutput.split(/\r?\n/).filter(Boolean)
  const branchLine = lines[0] || ''
  state.branch = await commandOrEmpty('git', ['branch', '--show-current'], blogPath)
  const aheadMatch = branchLine.match(/ahead (\d+)/)
  const behindMatch = branchLine.match(/behind (\d+)/)
  state.ahead = aheadMatch ? Number(aheadMatch[1]) : 0
  state.behind = behindMatch ? Number(behindMatch[1]) : 0
  state.changes = lines.slice(1).map(line => ({
    status: line.slice(0, 2).trim() || '??',
    file: line.slice(3).trim()
  }))
  state.clean = state.changes.length === 0
  state.remote = await commandOrEmpty('git', ['remote', 'get-url', 'origin'], blogPath)
  state.lastCommit = await commandOrEmpty('git', ['log', '-1', '--pretty=%h %s'], blogPath)
  return state
}

export async function initializeProject(payload: InitPayload): Promise<OperationResult> {
  const details: string[] = []
  const blogPath = payload.blogPath.trim()
  if (!blogPath) return { ok: false, message: 'Choose a blog directory first.', details }

  ensureDirectory(blogPath)

  if (payload.mode === 'clone') {
    if (!payload.cloneUrl) return { ok: false, message: 'Clone URL is required.', details }
    if (!isDirectoryEmpty(blogPath)) return { ok: false, message: 'Clone target must be empty.', details }
    await runCommand('git', ['clone', payload.cloneUrl, '.'], { cwd: blogPath, timeoutMs: 180_000 })
    details.push('Cloned source repository directly into the blog directory.')
  } else if (!isHexoProject(blogPath)) {
    if (!isDirectoryEmpty(blogPath)) return { ok: false, message: 'New Hexo initialization requires an empty directory.', details }
    await runCommand('npx', ['--yes', 'hexo-cli', 'init', '.'], { cwd: blogPath, timeoutMs: 240_000 })
    details.push('Created a new Hexo project.')
    if (payload.installDependencies) {
      await runCommand('npm', ['install'], { cwd: blogPath, timeoutMs: 240_000 })
      details.push('Installed npm dependencies.')
    }
  }

  await ensureGitignore(blogPath)
  details.push('Updated .gitignore for Git-first Hexo source management.')

  details.push(...await ensureGitRepo(blogPath, payload.branch))

  if (payload.gitUser) await runCommand('git', ['config', 'user.name', payload.gitUser], { cwd: blogPath, timeoutMs: 20_000 })
  if (payload.gitEmail) await runCommand('git', ['config', 'user.email', payload.gitEmail], { cwd: blogPath, timeoutMs: 20_000 })

  if (!(await hasCommits(blogPath))) {
    details.push(...await commitIfNeeded(blogPath, 'Initialize Hexo blog source'))
  }

  return {
    ok: true,
    message: 'Hexo source project is ready.',
    details,
    state: await detectProject(blogPath)
  }
}

export async function setOriginRemote(blogPath: string, remoteUrl: string): Promise<OperationResult> {
  await ensureGitRepo(blogPath, 'main')
  const existing = await commandOrEmpty('git', ['remote', 'get-url', 'origin'], blogPath)
  if (existing) {
    await runCommand('git', ['remote', 'set-url', 'origin', remoteUrl], { cwd: blogPath, timeoutMs: 20_000 })
  } else {
    await runCommand('git', ['remote', 'add', 'origin', remoteUrl], { cwd: blogPath, timeoutMs: 20_000 })
  }
  return {
    ok: true,
    message: 'Origin remote is configured.',
    details: [remoteUrl],
    state: await detectProject(blogPath)
  }
}

export async function commitAndPush(blogPath: string, message: string): Promise<OperationResult> {
  const details: string[] = []
  await ensureGitRepo(blogPath, 'main')
  details.push(...await commitIfNeeded(blogPath, message || 'Update Hexo source'))

  const state = await detectProject(blogPath)
  const branch = state.branch || 'main'
  if (!state.remote) return { ok: false, message: 'Configure origin before pushing.', details, state }

  await runCommand('git', ['push', '-u', 'origin', branch], { cwd: blogPath, timeoutMs: 180_000 })
  details.push(`Pushed ${branch} to origin.`)

  return {
    ok: true,
    message: 'Source changes were pushed to GitHub.',
    details,
    state: await detectProject(blogPath)
  }
}

export async function pullFromOrigin(blogPath: string): Promise<OperationResult> {
  const state = await detectProject(blogPath)
  if (!state.isGit) return { ok: false, message: 'The blog directory is not a Git repository.', details: [], state }
  if (!state.remote) return { ok: false, message: 'Configure origin before pulling.', details: [], state }
  const branch = state.branch || 'main'
  await runCommand('git', ['pull', '--ff-only', 'origin', branch], { cwd: blogPath, timeoutMs: 180_000 })
  return {
    ok: true,
    message: 'Pulled latest source changes.',
    details: [`Pulled origin/${branch} with fast-forward only.`],
    state: await detectProject(blogPath)
  }
}

export async function createGitHubRepo(payload: {
  blogPath: string
  owner: string
  repo: string
  visibility: 'public' | 'private'
  pushAfterCreate: boolean
}): Promise<OperationResult> {
  const fullName = `${payload.owner}/${payload.repo}`
  const args = ['repo', 'create', fullName, payload.visibility === 'private' ? '--private' : '--public']
  if (payload.blogPath) args.push('--source', payload.blogPath, '--remote', 'origin')
  if (payload.pushAfterCreate) args.push('--push')
  await runCommand('gh', args, { cwd: payload.blogPath || undefined, timeoutMs: 180_000 })
  return {
    ok: true,
    message: `GitHub repository ${fullName} is ready.`,
    details: [payload.pushAfterCreate ? 'Created remote and pushed current branch.' : 'Created remote and configured origin.'],
    state: payload.blogPath ? await detectProject(payload.blogPath) : undefined
  }
}

export async function writePagesWorkflow(blogPath: string): Promise<OperationResult> {
  const state = await detectProject(blogPath)
  const branch = state.branch || 'main'
  const workflowDir = path.join(blogPath, '.github', 'workflows')
  fs.mkdirSync(workflowDir, { recursive: true })
  const workflow = `name: Deploy Hexo to GitHub Pages

on:
  push:
    branches: [${branch}]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Generate static site
        run: npx hexo generate

      - name: Upload Pages artifact
        uses: actions/upload-pages-artifact@v3
        with:
          path: ./public

  deploy:
    environment:
      name: github-pages
      url: \${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - name: Deploy to GitHub Pages
        id: deployment
        uses: actions/deploy-pages@v4
`
  fs.writeFileSync(path.join(workflowDir, 'pages.yml'), workflow, 'utf8')
  await ensureGitignore(blogPath)
  return {
    ok: true,
    message: 'GitHub Pages workflow was written.',
    details: ['GitHub Actions will build Hexo remotely from the source repository.'],
    state: await detectProject(blogPath)
  }
}
