# 第三方组件许可声明（Third-Party Notices）

本项目（ChemLab · 普通化学虚拟实验台）以 MIT 许可发布，许可证全文见仓库根目录 `LICENSE`。
本文件列出随项目分发或用于构建的第三方组件及其许可，供评阅与再分发时核对。

构建产物（`dist/`）只包含 **three.js** 与项目自身代码；Vite 与 Vitest 仅在开发与构建阶段使用，不进入产物。

## 随产物分发的组件

| 组件 | 版本 | 许可 | 用途 | 版权声明 |
| :--- | :--- | :--- | :--- | :--- |
| three.js | 0.182.0 | MIT | 首页粒子与分子 3D 场景 | Copyright © 2010-2025 three.js authors |

### three.js — MIT License

```text
The MIT License

Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 仅用于开发与构建的组件

| 组件 | 版本 | 许可 | 用途 | 是否进入产物 |
| :--- | :--- | :--- | :--- | :--- |
| Vite | 7.2.x | MIT | 开发服务器与打包 | 否 |
| Vitest | 4.x | MIT | 单元测试（444 项） | 否 |
| @fontsource/noto-serif-sc | 5.3.x | SIL Open Font License 1.1 | 备用字体包，当前未在代码中引用，未进入产物 | 否 |

说明：站点实际使用的是系统字体（英文 Times New Roman、中文楷体），仓库与 `dist/` 中**不含任何字体文件**，因此不涉及字体再分发。

## 与其他内容的关系

1. **教材内容不在本许可范围内。** 项目参考《普通化学原理》（第 4 版，华彤文、王颖霞、卞江、陈景祖 编著，北京大学出版社，2013）的章节结构与知识点；讲解文字为本项目重写，不收录原书正文、插图、表格与扫描件。教材内容的著作权归原作者与出版社。
2. **课程讲义不在本许可范围内。** 章节划分参考本学期课程讲义，讲义著作权归授课教师。
3. 若权利人认为本项目存在不当使用，请通过仓库 Issue 联系，核实后将立即移除相关内容。

最后更新：2026-12-14
