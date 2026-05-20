import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownToLine,
  Check,
  CircleDot,
  Cloud,
  Code2,
  FolderOpen,
  GitBranch,
  Github,
  HardDrive,
  Loader2,
  RefreshCcw,
  Rocket,
  Save,
  Settings2,
  UploadCloud
} from 'lucide-react'
import type { GitHubSettings, InitPayload, OperationResult, ProjectState, Settings } from './types/electron'

const defaultGithub: GitHubSettings = {
  owner: 'FengYuchen1314',
  repo: '',
  visibility: 'public',
  remoteUrl: ''
}

const defaultSettings: Settings = {
  currentPath: '',
  recentPaths: [],
  github: defaultGithub
}

type HexoStudioApi = Window['hexoStudio']

const previewApi: HexoStudioApi = {
  getSettings: async () => defaultSettings,
  saveSettings: async payload => payload,
  selectBlogDirectory: async () => null,
  detectProject: async blogPath => ({
    path: blogPath,
    exists: Boolean(blogPath),
    isGit: false,
    isHexo: false,
    branch: '',
    remote: '',
    clean: true,
    ahead: 0,
    behind: 0,
    changes: [],
    lastCommit: ''
  }),
  initializeProject: async () => ({ ok: false, message: '请在 Electron 应用中执行此操作。', details: [] }),
  setOriginRemote: async () => ({ ok: false, message: '请在 Electron 应用中执行此操作。', details: [] }),
  commitAndPush: async () => ({ ok: false, message: '请在 Electron 应用中执行此操作。', details: [] }),
  pullFromOrigin: async () => ({ ok: false, message: '请在 Electron 应用中执行此操作。', details: [] }),
  createGitHubRepo: async () => ({ ok: false, message: '请在 Electron 应用中执行此操作。', details: [] }),
  writePagesWorkflow: async () => ({ ok: false, message: '请在 Electron 应用中执行此操作。', details: [] }),
  openExternal: async () => false
}

function getApi(): HexoStudioApi {
  return (window as Window & { hexoStudio?: HexoStudioApi }).hexoStudio || previewApi
}

function isOperationResult(value: ProjectState | OperationResult): value is OperationResult {
  return 'ok' in value
}

function StatusPill({ tone, children }: { tone: 'good' | 'warn' | 'neutral' | 'bad'; children: string }) {
  return <span className={`pill pill-${tone}`}>{children}</span>
}

function Panel({
  title,
  icon,
  children,
  action
}: {
  title: string
  icon: React.ReactNode
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <section className="panel">
      <div className="panel-title">
        <div className="panel-title-left">
          {icon}
          <h2>{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [blogPath, setBlogPath] = useState('')
  const [project, setProject] = useState<ProjectState | null>(null)
  const [busy, setBusy] = useState('')
  const [logs, setLogs] = useState<string[]>([])
  const [initMode, setInitMode] = useState<'new' | 'clone'>('new')
  const [cloneUrl, setCloneUrl] = useState('')
  const [branch, setBranch] = useState('main')
  const [installDependencies, setInstallDependencies] = useState(true)
  const [gitUser, setGitUser] = useState('Hexo Studio 2')
  const [gitEmail, setGitEmail] = useState('hexo-studio2@local')
  const [commitMessage, setCommitMessage] = useState('Update Hexo source')
  const api = useMemo(() => getApi(), [])

  const github = settings.github || defaultGithub
  const canRun = Boolean(blogPath && !busy)

  const summary = useMemo(() => {
    if (!project?.exists) return '请选择或创建一个 Hexo 源目录'
    if (!project.isHexo) return '目录存在，但还不是 Hexo 项目'
    if (!project.isGit) return 'Hexo 项目已就绪，等待初始化 Git'
    if (project.clean) return '源文件干净，可以继续写作或推送'
    return `${project.changes.length} 个源文件变更待提交`
  }, [project])

  function appendLog(result: OperationResult | string) {
    const items = typeof result === 'string' ? [result] : [result.message, ...(result.details || [])]
    setLogs(previous => [...items.filter(Boolean), ...previous].slice(0, 14))
  }

  async function loadSettings() {
    const next = await api.getSettings()
    setSettings(next)
    setBlogPath(next.currentPath || '')
    if (next.currentPath) await refreshProject(next.currentPath)
  }

  async function refreshProject(target = blogPath) {
    if (!target) return
    const result = await api.detectProject(target)
    if (isOperationResult(result)) {
      appendLog(result)
      return
    }
    setProject(result)
    if (result.branch) setBranch(result.branch)
  }

  async function runTask(label: string, task: () => Promise<OperationResult>) {
    setBusy(label)
    try {
      const result = await task()
      appendLog(result)
      if (result.state) setProject(result.state)
    } finally {
      setBusy('')
    }
  }

  useEffect(() => {
    void loadSettings()
  }, [])

  async function chooseDirectory() {
    const result = await api.selectBlogDirectory()
    if (!result) return
    setSettings(result.settings)
    setBlogPath(result.path)
    await refreshProject(result.path)
  }

  async function saveGithub(patch: Partial<GitHubSettings>) {
    const next: Settings = {
      ...settings,
      currentPath: blogPath,
      github: { ...github, ...patch }
    }
    const saved = await api.saveSettings(next)
    setSettings(saved)
  }

  function initialize() {
    const payload: InitPayload = {
      blogPath,
      mode: initMode,
      cloneUrl,
      branch,
      installDependencies,
      gitUser,
      gitEmail
    }
    void runTask('初始化中', () => api.initializeProject(payload))
  }

  function createRepo() {
    void runTask('创建仓库中', () =>
      api.createGitHubRepo({
        blogPath,
        owner: github.owner,
        repo: github.repo,
        visibility: github.visibility,
        pushAfterCreate: false
      })
    )
  }

  function setOrigin() {
    void runTask('配置远端中', () => api.setOriginRemote({ blogPath, remoteUrl: github.remoteUrl }))
  }

  function commitPush() {
    void runTask('推送中', () => api.commitAndPush({ blogPath, message: commitMessage }))
  }

  function pull() {
    void runTask('拉取中', () => api.pullFromOrigin(blogPath))
  }

  function writeWorkflow() {
    void runTask('写入 workflow', () => api.writePagesWorkflow(blogPath))
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Code2 size={22} />
          </div>
          <div>
            <h1>Hexo Studio 2</h1>
            <p>Git-first blog manager</p>
          </div>
        </div>

        <button className="primary-button" type="button" onClick={chooseDirectory} disabled={Boolean(busy)}>
          <FolderOpen size={18} />
          选择博客目录
        </button>

        <div className="path-box" title={blogPath}>
          <HardDrive size={16} />
          <span>{blogPath || '尚未选择目录'}</span>
        </div>

        <div className="side-status">
          <StatusPill tone={project?.isHexo ? 'good' : 'neutral'}>{project?.isHexo ? 'Hexo' : '未初始化'}</StatusPill>
          <StatusPill tone={project?.isGit ? 'good' : 'warn'}>{project?.isGit ? 'Git' : '无 Git'}</StatusPill>
          <StatusPill tone={project?.remote ? 'good' : 'neutral'}>{project?.remote ? 'Origin' : '无远端'}</StatusPill>
        </div>

        {settings.recentPaths.length > 0 && (
          <div className="recent">
            <h3>最近项目</h3>
            {settings.recentPaths.map(item => (
              <button
                type="button"
                key={item}
                className={item === blogPath ? 'recent-item active' : 'recent-item'}
                onClick={() => {
                  setBlogPath(item)
                  void refreshProject(item)
                }}
              >
                {item}
              </button>
            ))}
          </div>
        )}
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">当前状态</p>
            <h2>{summary}</h2>
          </div>
          <button className="icon-button" type="button" aria-label="刷新状态" title="刷新状态" onClick={() => refreshProject()} disabled={!canRun}>
            {busy ? <Loader2 className="spin" size={18} /> : <RefreshCcw size={18} />}
          </button>
        </header>

        <div className="grid">
          <Panel title="初始化" icon={<Settings2 size={18} />}>
            <div className="segmented" role="tablist" aria-label="初始化方式">
              <button type="button" className={initMode === 'new' ? 'selected' : ''} onClick={() => setInitMode('new')}>
                新建 Hexo
              </button>
              <button type="button" className={initMode === 'clone' ? 'selected' : ''} onClick={() => setInitMode('clone')}>
                克隆源仓库
              </button>
            </div>

            {initMode === 'clone' && (
              <label className="field">
                <span>源仓库地址</span>
                <input value={cloneUrl} onChange={event => setCloneUrl(event.target.value)} placeholder="https://github.com/user/blog-source.git" />
              </label>
            )}

            <div className="two-col">
              <label className="field">
                <span>默认分支</span>
                <input value={branch} onChange={event => setBranch(event.target.value)} placeholder="main" />
              </label>
              <label className="field checkbox-field">
                <input type="checkbox" checked={installDependencies} onChange={event => setInstallDependencies(event.target.checked)} />
                <span>初始化后安装依赖</span>
              </label>
            </div>

            <div className="two-col">
              <label className="field">
                <span>Git 用户名</span>
                <input value={gitUser} onChange={event => setGitUser(event.target.value)} />
              </label>
              <label className="field">
                <span>Git 邮箱</span>
                <input value={gitEmail} onChange={event => setGitEmail(event.target.value)} />
              </label>
            </div>

            <button className="primary-button compact" type="button" onClick={initialize} disabled={!canRun}>
              <Check size={17} />
              准备源目录
            </button>
          </Panel>

          <Panel title="GitHub" icon={<Github size={18} />}>
            <div className="two-col">
              <label className="field">
                <span>Owner</span>
                <input value={github.owner} onChange={event => saveGithub({ owner: event.target.value })} />
              </label>
              <label className="field">
                <span>仓库名</span>
                <input value={github.repo} onChange={event => saveGithub({ repo: event.target.value })} placeholder="my-hexo-blog" />
              </label>
            </div>

            <div className="two-col">
              <label className="field">
                <span>可见性</span>
                <select value={github.visibility} onChange={event => saveGithub({ visibility: event.target.value as 'public' | 'private' })}>
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                </select>
              </label>
              <label className="field">
                <span>Origin URL</span>
                <input
                  value={github.remoteUrl}
                  onChange={event => saveGithub({ remoteUrl: event.target.value })}
                  placeholder="https://github.com/user/blog-source.git"
                />
              </label>
            </div>

            <div className="button-row">
              <button className="secondary-button" type="button" onClick={createRepo} disabled={!canRun || !github.owner || !github.repo}>
                <Cloud size={17} />
                创建仓库
              </button>
              <button className="secondary-button" type="button" onClick={setOrigin} disabled={!canRun || !github.remoteUrl}>
                <GitBranch size={17} />
                设置 origin
              </button>
              <button className="secondary-button" type="button" onClick={writeWorkflow} disabled={!canRun || !project?.isHexo}>
                <Rocket size={17} />
                Pages Workflow
              </button>
            </div>
          </Panel>

          <Panel
            title="同步"
            icon={<UploadCloud size={18} />}
            action={
              project?.branch ? (
                <span className="branch">
                  <GitBranch size={14} />
                  {project.branch}
                </span>
              ) : null
            }
          >
            <label className="field">
              <span>提交信息</span>
              <input value={commitMessage} onChange={event => setCommitMessage(event.target.value)} />
            </label>
            <div className="button-row">
              <button className="primary-button compact" type="button" onClick={commitPush} disabled={!canRun || !project?.isGit}>
                <UploadCloud size={17} />
                提交并推送
              </button>
              <button className="secondary-button" type="button" onClick={pull} disabled={!canRun || !project?.remote}>
                <ArrowDownToLine size={17} />
                拉取
              </button>
              {project?.remote && (
                <button className="ghost-button" type="button" onClick={() => api.openExternal(project.remote.replace(/\.git$/, ''))}>
                  <Github size={17} />
                  打开远端
                </button>
              )}
            </div>

            <div className="state-strip">
              <span>远端：{project?.remote || '未配置'}</span>
              <span>最后提交：{project?.lastCommit || '暂无'}</span>
            </div>
          </Panel>

          <Panel title="变更" icon={<CircleDot size={18} />}>
            {!project?.changes.length ? (
              <div className="empty-state">没有待提交的源文件变更</div>
            ) : (
              <ul className="changes">
                {project.changes.map(change => (
                  <li key={`${change.status}-${change.file}`}>
                    <span>{change.status}</span>
                    <strong>{change.file}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <Panel title="操作记录" icon={<Save size={18} />}>
          <div className="log-list">
            {busy && (
              <div className="log-item working">
                <Loader2 className="spin" size={16} />
                {busy}
              </div>
            )}
            {logs.length === 0 ? (
              <div className="empty-state">还没有执行记录</div>
            ) : (
              logs.map((item, index) => (
                <div className="log-item" key={`${item}-${index}`}>
                  {item}
                </div>
              ))
            )}
          </div>
        </Panel>
      </section>
    </main>
  )
}
