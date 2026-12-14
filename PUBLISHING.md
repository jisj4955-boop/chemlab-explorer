# 发布与分享指南

从“本地一份能跑的代码”到“别人点开链接就能试”，按顺序做下面几步即可。

## 0. 账号与版权信息

当前仓库地址已指向 `jisj4955-boop/chemlab-explorer`：`package.json` 的 `repository`、`bugs`、`homepage`，`README.md` 的 clone 地址，以及 `.github/ISSUE_TEMPLATE/config.yml` 的两个链接都已改好。

如果你要换到别的账号或组织，只需全局替换这几处的 `jisj4955-boop`。

另外确认 `LICENSE` 里的版权人。默认写的是 `ChemLab contributors`；如果你希望署本名或组织名，直接改这一行。

检查清单：

- [ ] 仓库地址与版权人已确认
- [ ] `npm run verify` 通过（439 项测试 + 构建）
- [ ] `README.md` 的截图路径存在（`docs/screenshots/`）
- [ ] 没有提交 `node_modules/`、`dist/`、`.env`、个人绝对路径
- [ ] 课程内容/题目没有抄录未授权的教材原文

## 1. 建仓库

### 方式 A：GitHub 网页上传（不装任何工具）

1. GitHub → New repository → 名称 `chemlab-explorer` → Public → 不要勾选初始化 README。
2. 在新仓库页面点 “uploading an existing file”，把本目录里的文件**全部**拖进去（`.github` 目录也要，网页支持拖文件夹）。
3. 提交信息写 `chore: initial open-source release`。

> 网页上传对隐藏文件（以 `.` 开头）不总是可靠；如果 `.github` 没传上去，可以用方式 B/C 补。

### 方式 B：GitHub Desktop（推荐给不想用命令行的人）

1. 安装 GitHub Desktop，登录 → File → Add local repository → 选择本目录。
2. 它会提示“这不是 Git 仓库”，点 **create a repository**，名称填 `chemlab-explorer`。
3. 提交全部文件 → Publish repository（取消勾选 “Keep this code private”）。

### 方式 C：命令行（需要 Git）

```powershell
cd C:\Users\LEGION\Downloads\chemlab-explorer
git init -b main
git add .
git commit -m "chore: initial open-source release"
git remote add origin https://github.com/YOUR-GITHUB-NAME/chemlab-explorer.git
git push -u origin main
```

## 2. 打开在线试用（GitHub Pages）

1. 仓库 → Settings → Pages → Build and deployment → Source 选 **GitHub Actions**。
2. 回到 Actions 标签，确认 `Deploy to GitHub Pages` 跑过一次且是绿色。
3. 得到的地址形如 `https://YOUR-GITHUB-NAME.github.io/chemlab-explorer/`，这个链接就可以直接发给测试的人。

首次部署会先跑测试，测试不过不会发布——这是有意的：坏版本不上线。

## 3. 发给测试者的消息模板

> ChemLab 是一个普通化学的虚拟实验练习站，纯网页、不用注册、不收集数据。
> 链接：<在此粘贴 Pages 地址>
> 建议用电脑 Chrome / Edge 打开，再用手机试一次。
> 想从零开始体验，用这个链接（会清空测试记录）：`<地址>/?test=1&fresh=1`
> 发现问题按 `docs/TESTING.md` 里的格式发我就行，截图最有帮助。

测试指南在 `docs/TESTING.md`，可以直接把文件发过去。

## 4. 打一个可分发的压缩包

不依赖 GitHub 时的做法（在 `Downloads` 下执行）：

```powershell
Compress-Archive -Path .\chemlab-explorer -DestinationPath .\chemlab-explorer-0.1.0-beta.1.zip -Force
```

压缩包里不要包含 `node_modules/`、`dist/`、`.tools/`（本仓库的 `.gitignore` 已排除，手动打包时注意别带上）。

## 5. 可选：发布到 npm

只有当你希望别人用 `npm i chemlab-explorer` 时才需要：

```bash
npm login
npm publish --tag beta    # 版本号含 -beta.1，必须用 beta 标签
```

如果 `chemlab-explorer` 已被占用，改名或改用 scope：`@your-name/chemlab-explorer`（同时改 `package.json` 的 `name` 与 README）。

## 6. 版本迭代

```bash
npm version patch   # 或 minor / major
```

然后更新 `CHANGELOG.md`，提交并打 tag；Pages 会自动重新部署。

## 常见问题

- **Pages 部署成功但页面空白**：检查 `vite.config.js` 的 `base` 是否为 `'./'`；本项目已是相对路径，放在子路径也能用。
- **Actions 里测试失败**：本地先跑 `npm test` 复现；注意 Node 版本需 ≥ 20.19。
- **别人打开很慢**：首包约 715 KB（gzip），慢网下正常；后续可做代码分割。
- **不想公开代码**：改用私有仓库 + 只发 `dist/` 给测试者；此时 Actions 的 Pages 需要付费计划。
