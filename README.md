# Hexo Studio 2

Hexo Studio 2 是一个基于 Electron 的 Hexo 博客本地管理器。它的核心思路是把博客源目录本身作为 Git 仓库管理，不再把源文件压成 zip，也不把本地 `public` 构建产物当作备份对象。

## 当前能力

- 选择本地 Hexo 博客目录，并检测 Hexo/Git/Origin 状态
- 新建 Hexo 项目，或从现有源仓库直接克隆
- 自动补齐适合 Hexo 源码仓库的 `.gitignore`
- 初始化 Git、设置提交作者、提交源文件
- 配置 `origin`，拉取、提交并推送到 GitHub
- 通过 GitHub CLI 创建 GitHub 仓库并绑定本地 `origin`
- 写入 GitHub Pages Actions workflow，让 GitHub 远端构建 `public`

## 为什么不是旧方案

旧方案的源码同步路径依赖压缩包：本地收集源目录、排除若干文件、生成 `source.zip`、创建临时仓库、提交压缩包、强推到远端，再在恢复时解压覆盖。这个流程对大博客很慢，也不利于审计每次写作变更。

新方案是 Git-first：

1. 博客源目录就是仓库。
2. 文章、主题配置、站点配置都以普通 Git diff 保存。
3. `node_modules/`、`public/`、`.deploy_git/` 等派生产物不入库。
4. 推送到 GitHub 后，由 GitHub Actions 运行 `npm ci` 和 `npx hexo generate`。
5. Pages 部署使用官方 `actions/deploy-pages`，本地不再承担构建和压缩备份工作。

## 本地开发

```bash
npm install
npm run dev
```

## 构建检查

```bash
npm run build
```

## 依赖要求

- Node.js 20+
- Git
- GitHub CLI `gh`，用于在应用内创建 GitHub 仓库
- 已登录 GitHub CLI：`gh auth login`

## 典型工作流

1. 选择一个空目录。
2. 点击“准备源目录”初始化 Hexo 和 Git。
3. 填写 GitHub owner/repo，点击“创建仓库”。
4. 点击“Pages Workflow”，写入远端构建部署配置。
5. 输入提交信息，点击“提交并推送”。

之后写文章只需要在源目录变更 Markdown，再提交并推送。GitHub Actions 会负责生成和发布站点。
