# ChemLab · 普通化学探索实验室

> 把化学讲明白，再亲手验证。

ChemLab 是一个**纯前端、可离线运行**的普通化学学习平台：先建立概念，再用可调参数的模型验证，最后进虚拟实验台动手操作并写报告。不需要后端、不需要账号，学习记录只保存在浏览器本地。

[![License: MIT](https://img.shields.io/badge/License-MIT-2f8f7f.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-439%20passing-2f8f7f.svg)](tests)
[![Node](https://img.shields.io/badge/node-%E2%89%A520.19-2f8f7f.svg)](package.json)
[![Version](https://img.shields.io/badge/version-0.1.0--beta.1-f0a25a.svg)](CHANGELOG.md)

**在线体验：** <https://jisj4955-boop.github.io/chemlab-explorer/> — 打开就能用，不用安装、不用注册，学习记录只存在你自己的浏览器里。

![首页](docs/screenshots/home-desktop.png)

## 这是什么

- **15 章 / 31 个学习单元**，覆盖从计量、气体、相变、溶液，到热力学、平衡、动力学、酸碱、沉淀、电化学、结构化学、元素化学的普通化学主线。
- **四层学习闭环**：知识学习 → 模型探究（可调参数 + 记录读数）→ 巩固练习（带易错点归因）→ 章末综合实验（分阶段任务 + 实验报告评分）。
- **15 个章末综合实验**，例如单分子膜法测阿伏伽德罗常数、碘钟反应求级数与活化能、银盐沉淀转化链、五瓶无标签白色粉末鉴定。
- **可拖拽的虚拟实验台**：滴定管、移液管、锥形瓶、电极与盐桥等器材支持放置、倾斜、倾倒、逐滴加入与自动读数。
- **28 项成就**（15 章成就 + 9 项隐藏成就 + 4 项终测成就），集齐章节成就后开放限时终测（92 题题库，随机组卷）。
- **首页诊断**：按作答与练习记录给出“下一步补什么”，并生成学习路径。
- **439 项自动化测试**覆盖计算内核、状态机、内容约束与渲染安全。

## 界面预览

| 知识学习（含教材出处与模型边界） | 章末综合实验（分阶段 + 报告） |
| --- | --- |
| ![知识学习](docs/screenshots/learn-desktop.png) | ![综合实验](docs/screenshots/capstone-kinetics-desktop.png) |

| 自由滴定实验台（器材架 / 台面 / 操作提示） | 移动端 |
| --- | --- |
| ![滴定实验台](docs/screenshots/titration-workbench.png) | ![移动端](docs/screenshots/learn-mobile.png) |

## 快速开始

环境要求：**Node.js ≥ 20.19**（推荐 22 LTS）。

```bash
git clone https://github.com/jisj4955-boop/chemlab-explorer.git
cd chemlab-explorer
npm install
npm run dev
```

打开终端提示的地址（默认 <http://localhost:5173>）。用手机或同局域网设备测试时，因为开发服务器已监听 `0.0.0.0`，直接访问 `http://<你的电脑 IP>:5173` 即可。

构建生产版本：

```bash
npm run build      # 输出到 dist/
npm run preview    # 本地预览构建产物
```

`vite.config.js` 里 `base: './'`，所以 `dist/` 可以直接放到任意静态托管（GitHub Pages、对象存储、校内服务器的子目录）而不需要改路径。仓库自带 `.github/workflows/deploy-pages.yml`，推到 GitHub 后打开 Pages 即可得到一个可分享的试用网址。

## 测试

```bash
npm test           # 跑一遍全部测试（439 项 / 32 个文件）
npm run test:watch # 开发时持续运行
npm run verify     # 测试 + 构建，提交前建议跑这个
```

用例覆盖：

- `tests/chemistry.test.js`、`numerics.test.js`：摩尔质量、pH、平衡与数值求根等计算内核。
- `tests/capstone-*.test.js`：每个章末实验的阶段推进、读数校验与报告判分。
- `tests/*-machine.test.js`：实验、练习、章末实验状态机的合法迁移。
- `tests/curriculum-content.test.js`：课程内容完整性（每节的易错点、模型说明、练习与教材出处齐备）。
- `tests/workbench-render-safety.test.js`：渲染层 XSS 与边界值安全。

> 浏览器端的人工验收可从 [`docs/TESTING.md`](docs/TESTING.md) 里的清单开始；`tests/browser-deep-driver.js` 是给浏览器控制台使用的交互脚本，不参与 `npm test`。

## 目录结构

```
chemlab-explorer/
├─ index.html                # 入口与启动屏
├─ src/
│  ├─ main.js                # 路由、页面渲染与交互编排（单页应用）
│  ├─ style.css / *.css      # 主题、阅读、实验台、成就样式
│  ├─ core/                  # 计算与状态：models、numerics、各状态机、存储
│  ├─ data/                  # 课程、题库、实验脚本、器材与分子数据（内容主体）
│  ├─ scene/                 # three.js 场景：实验台、粒子场、碳循环
│  └─ ui/                    # 可复用渲染组件与各类工作台
├─ tests/                    # vitest 用例（node 环境）
├─ tools/verify-mono.mjs     # 通过 CDP 做本地浏览器验收的辅助脚本
├─ docs/                     # 截图与测试指南
└─ vite.config.js            # Vite + Vitest 配置
```

更细的模块职责见 [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)。

## 试用模式（不影响正式进度）

- `?test=1`：进入**空白测试模式**，使用独立的 `localStorage` 键（`chemlab-progress-test-v1`），不污染正式学习进度，首页会显示“清空测试记录”。
- `?test=1&fresh=1`：进入测试模式并先清空测试记录，适合每次验收从第一章开始。

例如：<http://localhost:5173/?test=1&fresh=1#/module/acids/lab>

## 数据与隐私

- 没有后端、没有账号、没有埋点，也没有任何出站请求；依赖全部随包构建，不引 CDN。
- 学习进度、实验记录与成就保存在浏览器的 `localStorage`，清空浏览器数据即彻底删除。
- 因为数据在本地，换浏览器或换设备不会同步；这是当前版本的刻意取舍。

## 浏览器支持

Chrome / Edge / Firefox / Safari 的近两年版本。3D 场景需要 WebGL；移动端已做响应式布局（竖屏可用，实验台在窄屏下会切换为卡片式操作）。

## 参与贡献

欢迎提问题、补题目、改交互。请先读 [`CONTRIBUTING.md`](CONTRIBUTING.md) 与 [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)；安全相关问题请按 [`SECURITY.md`](SECURITY.md) 私下反馈。

## 许可证

[MIT](LICENSE)。课程文本、题目与实验脚本同样以 MIT 发布；若你基于它做二次开发或课堂使用，欢迎在 issue 里说一声。

---

## English

**ChemLab** is a fully client-side general chemistry learning platform: 15 chapters, 31 units, interactive model explorations, draggable virtual lab benches, 15 capstone experiments with graded reports, 28 achievements and a timed final exam. No backend, no tracking — progress lives in `localStorage`.

```bash
npm install && npm run dev   # Node >= 20.19
npm test                     # 439 tests
```

Licensed under MIT. Screenshots live in `docs/screenshots/`.
