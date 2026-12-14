# 架构说明

给准备改动代码的人看的速查。整体是“单页应用 + 纯函数内核 + 数据驱动内容”，没有框架、没有后端。

## 运行时结构

```
URL hash ──▶ pageFromHash() ──▶ renderApp() ──▶ 页面模板（字符串） ──▶ #app
                  │                 │
                  │                 ├─▶ 状态机（core/*Machine.js）
                  │                 ├─▶ 计算模型（core/models.js, numerics.js）
                  │                 └─▶ 3D 场景（scene/*，three.js）
                  └─▶ localStorage（core/storage.js）
```

- **路由**全部在 hash 里，不需要服务端 rewrite：
  - `#/` 首页
  - `#/lesson/<lessonId>/(learn|experiment|practice)`
  - `#/module/<moduleId>/(summary|lab|quiz)`
  - `#/achievements`、`#/exam`
- **渲染**是模板字符串 + 事件委托（`data-route`、`data-action`），没有虚拟 DOM；每次状态变化重渲染当前页，3D 场景通过 `LabScene` 单例复用，避免反复创建 WebGL 上下文。

## 目录分工

| 目录 | 职责 | 不要放什么 |
| --- | --- | --- |
| `src/core/` | 纯计算、状态机、存储、检索、成就判定 | DOM、`window`、样式 |
| `src/data/` | 课程、题库、实验脚本、器材与分子数据 | 逻辑分支、随机数 |
| `src/ui/` | 可复用组件与工作台渲染 | 科学公式推导 |
| `src/scene/` | three.js 场景与粒子动画 | 业务状态 |
| `src/main.js` | 路由、页面编排、事件处理 | 大段科学计算 |
| `tests/` | vitest（node 环境） | 需要浏览器的用例（放 `tools/` 或人工验收） |

## 关键模块

- `core/models.js` / `extended-models.js`：各节“模型探究”的输入 → 输出模型，返回读数、曲线数据与模型边界说明。
- `core/numerics.js`：求根、插值等数值工具；涉及平衡计算的模块都走这里，便于统一容差。
- `core/experimentMachine.js`：单节模型探究的状态机（设置参数 → 运行 → 记录 → 完成）。
- `core/practiceMachine.js` / `practiceSession.js`：练习进度、错题归因与重做。
- `core/capstoneMachine.js`：章末综合实验的阶段推进、操作日志、报告评分；状态可序列化进 `progress`。
- `core/titrationWorkbench.js` / `monolayerWorkbench.js`：实验台的纯函数内核（加入体积、读数、终点判断），与 `ui/*Workbench.js` 的渲染解耦。
- `core/storage.js`：`loadProgress` / `saveProgress`，版本化存储键，`TEST_MODE` 使用独立键。
- `core/achievements.js`：28 项成就的判定；章节成就按“读完 + 通过本章小测”点亮。
- `core/finalExam.js` + `data/final-exam-bank*.js`：限时组卷、判分与解析。
- `core/learning.js`：诊断与路径推荐，输入是练习/小测记录，输出是优先级列表。

## 数据模型要点

课程是三层结构：

```
MODULES（15 章）
  └─ LESSONS（31 节，按 lessonIds 归属章节）
       ├─ 知识学习：sections、pitfalls、modelNote、教材出处
       ├─ 模型探究：controls、task、simulate()
       └─ 巩固练习：题目 + 解析 + 易错点标签
  └─ 章末：QUIZZES（本章小测）+ CAPSTONE_LABS（综合实验：阶段、器材、判分）
```

`progress` 里保存：完成集合、练习记录、小测成绩、模型运行记录、章末实验状态与报告、成就集合、终测成绩。所有写入都经 `saveProgress()`，不要直接碰 `localStorage`。

## 测试策略

- `tests/*.test.js` 只在 node 环境跑，覆盖纯逻辑与内容约束，是 CI 的门槛。
- 内容完整性由 `curriculum-content.test.js` 守住：新增一节若缺易错点、模型说明或练习，会直接失败。
- 浏览器相关的人工验收清单在 `docs/TESTING.md`；`tests/browser-deep-driver.js` 是给 DevTools 控制台用的自动化脚本，不被 vitest 收集。
- `tools/verify-mono.mjs` 通过 CDP 连接已开调试端口的本地浏览器做截图/走查，属开发辅助。

## 扩展指引

- **加一节**：在 `curriculum.js` 里加 lesson（含 `sections`、`pitfalls`、`controls`、`simulate` 映射）、在 `bank-*.js` 补题、必要时在 `models.js` 加模型，然后跑 `npm run verify`。
- **加一个章末实验**：在 `capstones.js` 声明阶段与判分，`labApparatus.js` 配器材与手势，`capstoneMachine.js` 只处理通用推进逻辑。
- **改视觉**：主题变量集中在 `style.css` 顶部；组件样式按页面拆到 `reading.css`、`capstone.css`、`titration.css`、`achievements.css`。
