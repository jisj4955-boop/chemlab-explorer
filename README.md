# ChemLab · 普通化学探索实验室

> 把化学讲明白，再亲手验证。

ChemLab 是一个**纯前端、可离线运行**的普通化学学习平台：先建立概念，再用可调参数的模型验证，最后进虚拟实验台动手操作并写报告。不需要后端、不需要账号，学习记录只保存在浏览器本地。

## 提交信息

| 项目 | 内容 |
| --- | --- |
| 姓名 / 学号 | 吴政贤 / 2600091004 |
| 院系 | 化学与分子工程学院 |
| 课程 | 计算概论（2026 秋）大作业 |
| 仓库 | <https://github.com/jisj4955-boop/chemlab-explorer> |
| 评阅版本 | `v0.1.0-beta.1` · 代码提交 [`a532d55`](https://github.com/jisj4955-boop/chemlab-explorer/commit/a532d55191bce1016d8fd3d90e38eb4e654f2ef0)；此后的提交仅涉及文档与 PDF 排版 |
| 运行环境 | Node.js ≥ 20.19，npm ≥ 10，纯前端无外部服务 |
| 相关文档 | [`docs/REPORT.md`](docs/REPORT.md)（本 README 的提交版摘要）、[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)、[`docs/TESTING.md`](docs/TESTING.md)、[`docs/AI-COLLABORATION.md`](docs/AI-COLLABORATION.md) |

[![License: MIT](https://img.shields.io/badge/License-MIT-2f8f7f.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/tests-444%20passing-2f8f7f.svg)](tests)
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
- **444 项自动化测试**覆盖计算内核、状态机、内容约束与渲染安全。
## 课程知识与核心设计

这一节说明"为什么这样写"，对应课程里的数据结构、算法与复杂度分析。

### 1. 题库索引与抽题：哈希索引 + 配额采样

31 个小节各有 20 道练习（共 620 题），按小节 id 收在对象里（`src/data/banks.js`），`getBank(lessonId)` 是平均 O(1) 的查表，避免每次渲染遍历全库。

每次进入练习页只抽 6 题，并且按难度配额抽：1 基础 + 2 应用 + 3 进阶（`DRAW_MIX`）。实现用部分 Fisher–Yates（只洗前 k 个位置），时间 O(k)，空间 O(n) 的副本；抽完把 `questionIds` 固化进会话状态，页面重渲染时不再重抽，保证"同一次打开内不换题、不重排"。

### 2. 选项乱序与答案重映射

只打乱题目不够——原题库里 73% 的正确答案是 A。会话创建时对每题额外生成一个下标排列 `optionOrders`，渲染时按排列取选项，并把答案改写成 `answer = order.indexOf(原答案)`。这样"背 A"失效，而判分仍然是一次整数比较，O(1)。

### 3. 三套状态机：把交互从 DOM 里剥出来

实验（`experimentReducer`）、练习（`practiceReducer`）、章末综合实验（`capstoneReducer`）都是纯函数：`(state, action) → state`。非法动作（题号越界、未预测就运行、把滴管整管倒）返回原状态并给出提示，不抛异常。好处是可测试性：444 项用例里大多数直接调 reducer，不需要浏览器。

### 4. 学习诊断：带环检测的 DFS

`src/core/learning.js` 的前置知识图有 31 个节点。生成复习路径时用 DFS 做拓扑排序，并维护 `visiting` 集合做环检测：遇到回边就断开并标记，保证即使课程数据被改坏也不会死循环。复杂度 O(V+E)。

### 5. 终测组卷：种子随机 + 题型配额

终测从 92 题里抽 21 题（单选 25 / 多选 17 / 填空 27 / 排序 10 / 计算 13 的题库按比例配额），每卷 105 分、限时 120 分钟。组卷用带种子的伪随机数，卷号可复现，便于复盘"这一卷为什么这样出"。

### 6. 本地存储：先校验再落盘

所有存档读写都过一遍 `sanitize*`：校验类型、范围与 id 形状，丢弃非法条目而不是整份作废。这样手改 `localStorage`、旧版本字段缺失、写盘被浏览器拒绝，都不会让应用崩在启动阶段。写盘前还会裁剪记录条数（保留最近 50 条），避免无限增长。

### 7. 单分子膜实验的数值链路

学生只拿到"滴数、量筒读数、水槽内径"，平台反推：

```text
V(酸) = n(滴) × V(滴) × c / ρ
d     = V(酸) / A            A = πr²
Nₐ    = M / (ρ × S × d)      S ≈ 0.22 nm²
```

粉层过厚会降低铺展效率、铺满后多滴会形成透镜状油滴、读数偏差会一路传进 Nₐ——这些都作为"误差来源"保留在结果里，而不是悄悄修正。

### 8. 取舍

- **纯前端 vs 后端**：放弃账号与跨设备同步，换来零部署、零隐私风险、可离线。代价是换设备即丢进度，已在"局限"里写明。
- **单包 vs 分块**：已按内容域拆成 8 个产物（见"局限与改进"里的构建体积条目）。分块让浏览器并行下载、跨版本命中缓存；但各块仍是静态 import，首屏总量并未真正下降，要再降必须做路由级懒加载。
- **2D SVG 实验台 vs 3D**：实验台用 SVG + 绝对定位，拖拽与命中判定简单、移动端可控；3D 只用在分子与晶体这类"必须看立体"的场景。

## 界面预览

| 知识学习（含模型边界与易错点） | 章末综合实验（分阶段 + 报告） |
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
npm test           # 跑一遍全部测试（444 项 / 32 个文件）
npm run test:watch # 开发时持续运行
npm run verify     # 测试 + 构建，提交前建议跑这个
```

用例覆盖：

- `tests/chemistry.test.js`、`numerics.test.js`：摩尔质量、pH、平衡与数值求根等计算内核。
- `tests/capstone-*.test.js`：每个章末实验的阶段推进、读数校验与报告判分。
- `tests/*-machine.test.js`：实验、练习、章末实验状态机的合法迁移。
- `tests/curriculum-content.test.js`：课程内容完整性（每节的易错点、模型说明、练习、图表数据与章号归属齐备）。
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

## 局限与改进

**已知局限（如实记录）**

- 进度只存在本机 `localStorage`，换浏览器/换设备不同步；清缓存即清进度。
- 模型是教学简化：理想气体、忽略活度系数、反应级数由实验数据给定，不追求科研级精度。
- 构建已按内容域拆成 8 个块，但仍是静态 import：首屏需下载全部分块（合计约 2.2 MB / gzip 约 715 KB），最大块 549 KB。分块只赚并行与缓存，未降首屏总量。
- `src/main.js` 仍承担路由与大部分页面编排（约 2.3k 行），渲染函数偏长，是当前最该拆的文件。
- 移动端实验台为固定视角的 2D 台面，触屏拖拽的手感弱于鼠标，器材多时台面会显得拥挤。
- 题库源数据里正确答案分布偏向 A（620 题中 453 题答案为 A），目前靠选项乱序抵消，源数据尚未再平衡。
- 没有 i18n，也没有 PWA 离线缓存；断网后只能靠已打开的页面。

**本轮修复（2026-12）**

- 课后检验结果此前 100% 不落盘（`sanitizeAssessments` 要求的字段与写入字段不一致），已修并补选项记录。
- 完成判定改为"实验做完 + 本节练习答对 ≥4 题"；此前只要点"完成实验"就算学完。
- 终测门槛由硬编码 14 改为按章节成就总数（15）动态计算，文案同步。
- 废料缸：容量由 500 mL 提到 1000 mL（两槽约 800 mL），新增"倒空废液缸（回收）"操作，修掉"满了就无路可走"的死局。
- 滴管必须吸硬脂酸溶液才能铺膜；装蒸馏水会被拒绝，不再能凭空造膜。
- 膜未铺满（覆盖 <100%）不允许记录，堵掉"几滴就凑一组平行数据"的伪造路径；加水前必须先倒空旧水槽。
- 移动端：实验台在窄屏塌成 0 宽（`align-items:start` + flex column）、公式被截断、章末数据表溢出、3D 场景顶部提示叠字，均已修。
- 首页碳原子里的 C 改为按字形包围盒光学居中；全局字体统一为英文 Times New Roman、中文楷体。

**第二轮修复（2026-12，来自同学试用的反馈）**

- "字太多不舒服"：正文 52 段超过 130 字的"巨段"按句意重新分段（只挪断句、不改字），最长单段 202 → 138 字，段落 188 → 238，每节最多 4 段；正文与题干由两端对齐改为左对齐 + `text-wrap: pretty`，修掉窄屏公式前后被拉开的大空隙。
- 仪器图纸：废液缸此前借用烧杯图形（刻度写死到 150），现改为独立的宽口矮缸，刻度随容量生成（200–1000 mL）；烧杯刻度也随容量生成；台面字号单独限到 9px，不再被全局 16px 规则放大。
- 倾倒动画：由直线"激光"改为贝塞尔采样的锥度液柱 + 落点涟漪，并把瓶口抬高到液面之上，保证有可见落差。
- 实验台重复放置：同一件非试剂器材只允许放一件，新增落点自动错开；试剂瓶仍按试剂区分。
- 首页章节点字幕在切换时会短暂重影，现改为标题交叉淡入、字幕在切换中点硬切，不再出现两行叠字。

**第三轮整理（2026-12）**

- 删除 16 个不可达模块（424.7 KB）：`advanced-*.js`、`textbook-*.js`、`chapter-notes.js`、`exercises.js`、`learning-content.js`、`question-bank.js`、`reflections.js`、`src/ui/apparatus.js`。`src/core/graph.js` 未删——它承载 49 项测试，删掉会让测试从 444 掉到 395，故保留。
- 构建按内容域拆块（`vite.config.js` 的 `manualChunks`）：vendor 532 KB、content-foundations 549 KB、content-lessons 488 KB、content-misc 336 KB、ui 92 KB、scene 53 KB、index 139 KB、CSS 110 KB。

**下一步**

- 拆 `main.js`：按路由动态 `import()`，顺带把首屏体积降下来。
- 接入 `src/core/graph.js` 的 BFS/显式拓扑，替换 `learning.js` 里的手写 DFS，减少重复实现。
- 增加端到端测试（Playwright）覆盖"完成实验 → 练习 → 成就"这条主链路。
- 再平衡题库答案分布，减少对选项乱序的依赖。

## 来源与 AI 使用声明

**引用与来源**

- **主要参考教材**：《普通化学原理》（第 4 版），华彤文、王颖霞、卞江、陈景祖 编著，北京大学出版社，2013 年。此外参考本学期课程讲义。
- **复用范围**：章节顺序、知识点选取、术语与公式表述与上述教材对应；平台内的讲解文字按课程大纲自行重写，不复制教材原文，不收录原书插图、表格与扫描件；部分练习题的考点取材于教材课后题，题干、选项与解析均重新撰写。
- **重合度核查**：以教材全文为基准做过一次连续重合比对（2623 条站点文本 × 44.76 万字），最长连续重合在改写后低于 15 字，无实质性相似；方法与结果见 [`docs/COPYRIGHT-AUDIT.md`](docs/COPYRIGHT-AUDIT.md)，脚本为 `tools/copyright_check.py`。
- 题库与实验脚本、界面与代码为本项目自行编写。题目的 `sourceType` 字段区分文字来源：`original` 为自行撰写，`adapted` 为由课后题改写并附 `adaptedFrom` 出处。
- 依赖：three.js（3D 场景，随产物分发）、Vite（构建）、Vitest（测试），均为 MIT 许可；第三方声明见 [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)。
- **版权边界**：本项目以 MIT 许可发布，该许可仅覆盖本人编写的代码与文字，不覆盖《普通化学原理》的任何内容；教材内容的著作权归原作者与北京大学出版社。若权利人认为本项目存在不当使用，请通过仓库 Issue 联系，我会在核实后立即移除相关内容。

**AI 使用声明**

```text
使用工具：① Qoder（阿里 Qoder IDE 智能体）：本项目绝大部分代码由它生成；
  ② Doubao（豆包）Agent：本轮的深度测试、缺陷修复、构建与文档整理
参与环节：
  Qoder —— SPA 架构与实现：31 个学习单元的知识内容与推导、15 个章末实验的流程与判分、
    三套状态机、题库与选项乱序、成就与终测组卷、3D 粒子与分子场景、全部 CSS 与响应式；
    按我的逐条反馈迭代（同一会话 149 条指令、9,449 条 agent 回复，2026-12-07 至 12-14）
  Doubao —— 三轮深度测试（含无头浏览器双视口回归）、缺陷定位与修复、死代码清理与
    构建分块、README / PDF / 测试文档
本人完成的设计、修改与判断（全部产品决策由我提出并验收）：
  课程骨架：四部分（微观 → 热力学 → 动力学 → 各类平衡）、每章一个综合实验、
    四层闭环（知识学习 / 模型探究 / 巩固练习 / 章末实验）
  与教材对齐：章节分法、知识点取舍、"知识点不删，只做简短笔记"
  游戏化：章节成就 + 隐藏成就（只给提示不给答案）+ 集齐后解锁限时终测（120 分钟）
  实验真实性：否决"长按几秒算完成"，要求器材从架上取出、润洗、自己读数与记录，倾倒要像真倒水
  视觉与排版：深蓝黑底 + 碳暖金 / 氧柔红 / 氢乳白；粒子模型居中；英文 Times New Roman、
    中文楷体；正文字号不小于 12–14pt 观感
  验收与否决：逐轮试用后指出问题（如"器材架摆的都是操作按钮""第三章没有实验""字撞在一起"），
    决定返工范围
验证方法及结果：npm test 444 项全部通过、npm run build 通过（8 个分块产物）；
  无头浏览器 1440×980 与 390×844 回归排版、公式换行、实验台宽度、废液缸刻度与容量一致性；
  手工走通"预测 → 运行 → 完成 → 6 题练习 → 完成标记落盘"链路
代表性协作案例或记录位置：docs/AI-COLLABORATION.md（含 Qoder 与本轮豆包各自做了什么）
引用与复用的外部资源：见上节"引用与来源"
```

## 许可证

[MIT](LICENSE)。课程文本、题目与实验脚本同样以 MIT 发布；若你基于它做二次开发或课堂使用，欢迎在 issue 里说一声。

---

## English

**ChemLab** is a fully client-side general chemistry learning platform: 15 chapters, 31 units, interactive model explorations, draggable virtual lab benches, 15 capstone experiments with graded reports, 28 achievements and a timed final exam. No backend, no tracking — progress lives in `localStorage`.

```bash
npm install && npm run dev   # Node >= 20.19
npm test                     # 444 tests
```

Licensed under MIT. Screenshots live in `docs/screenshots/`.
