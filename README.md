# GitHub 手机版

一个纯前端的 **GitHub 移动网页客户端**，用手机浏览器即可查看和管理仓库：浏览仓库列表、文件目录、文件内容（代码 / Markdown）、Issues 和评论。数据直接来自 GitHub 官方 API，不经过任何第三方服务器。

可以部署到 GitHub Pages，并在手机上「添加到主屏幕」，像 APP 一样使用（支持离线打开应用外壳）。

## 功能

- 输入用户名查看任意用户的公开仓库；填令牌后查看自己的（含私有）仓库。
- 仓库详情：star、fork、语言、License、默认分支。
- 文件树浏览，目录层级导航（面包屑），查看代码文件与 Markdown 渲染。
- Issues 列表与详情、评论查看。
- Personal Access Token 只保存在本机浏览器 `localStorage`，只发给 `api.github.com`。
- PWA：`manifest.json` + Service Worker，可添加到主屏幕，外壳可离线打开。

## 用网页版 GitHub 部署（全程浏览器操作，不需要 git 命令）

### 1. 新建仓库

1. 打开 <https://github.com> 并登录。
2. 点右上角 **+** → **New repository**。
3. Repository name 填 `github-mobile`（或任意名字）。
4. 选 **Public**（公开；Pages 免费且不需要额外设置）。
5. 不要勾选 “Add a README”，直接点 **Create repository**。

### 2. 上传文件

在新仓库页点 **uploading an existing file**（或 **Add file → Upload files**）：

1. 把本文件夹里这 8 个文件/目录拖进去：
   - `index.html`
   - `styles.css`
   - `app.js`
   - `manifest.json`
   - `sw.js`
   - `icon.svg`（可选）
   - `icons/icon-192.png`
   - `icons/icon-512.png`
2. 页面底部点 **Commit changes**（默认直接提交到 `main` 分支即可）。

> 注意：不要上传 `make-icons.py`（可选图标生成脚本，不是运行必需）。

### 3. 开启 GitHub Pages

1. 进入仓库 → **Settings**。
2. 左侧点 **Pages**。
3. **Build and deployment → Source** 选 **Deploy from a branch**。
4. **Branch** 选 `main`，目录选 **/ (root)**，点 **Save**。
5. 等 1 分钟左右，页面上方会显示：
   `Your site is live at https://<你的用户名>.github.io/github-mobile/`

### 4. 手机打开并添加到主屏幕

1. 手机浏览器打开上面的地址。
2. Chrome / Edge：菜单 → **添加到主屏幕 / 安装应用**。
3. iOS Safari：分享 → **添加到主屏幕**。
4. 之后从桌面图标打开，就像原生 APP。

## 设置令牌（可选但推荐）

不设令牌也能看公开仓库，但 API 每小时只有 60 次，且看不到私有仓库。设置令牌后为 5000 次/小时。

1. 网页版 GitHub → 头像 → **Settings → Developer settings → Personal access tokens → Fine-grained tokens**。
2. 点 **Generate new token**。
3. Repository access 选 **Only select repositories** 并勾选需要的仓库，或选 **All repositories**。
4. Permissions 里把 **Contents**、**Issues**、**Metadata** 设为 **Read-only**。
5. 生成后复制令牌，在 APP 的「设置」页粘贴保存。

> 令牌很敏感：只在本机浏览器 `localStorage` 保存，只发送给 `api.github.com`；不要在公共电脑上使用，不要分享令牌。

## 安全与限制

- 纯静态站点，无后端；所有请求直接从浏览器发往 `api.github.com` / `raw.githubusercontent.com`。
- 私有仓库的大文件（超过约 900 KB）无法用 raw 链接读取，代码预览可能失败。
- 未登录状态受 GitHub API 速率限制（60 次/小时）。
- 不提供写入操作（发 Issue、评论、star 等只读）。

## 本地开发

直接用浏览器打开 `index.html` 即可（Service Worker 在 `file://` 下不生效，属正常现象）；也可以用任意静态服务器：

```bash
python -m http.server 8000
```

然后打开 <http://localhost:8000>。
