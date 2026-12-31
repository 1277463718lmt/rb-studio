# 工程规范

[文档中心](../README.md) · [开发与构建](README.md)

新增模块前先确定[文件归属和依赖方向](project-structure.md#新增模块时如何放文件)。桌面端使用 Electron、Vue 3 和 TypeScript，ROM 领域逻辑由主进程与渲染层共享。

## TypeScript、Vue 和样式

- 新文件使用 UTF-8 无 BOM 和 LF。编辑既有文件时先确认编码，保留原有换行。遵循 `.editorconfig` 和 `eslint.config.mjs`，使用两空格缩进、双引号、无分号和严格相等。
- 函数和变量用 `camelCase`，布尔值用 `is`、`has`、`can` 或 `show` 表明语义。对外数据明确单位和含义，如 `offsetBytes`、`tileWidth`。项目版本以 `package.json` 为准，ROM 版本由对应配置提供。
- 新组件使用 `<script setup lang="ts">`，通过 `defineProps` 和 `defineEmits` 声明属性与事件类型。父组件持有状态，子组件发出操作意图。避免修改传入对象的内部字段。
- 仅用于展示的派生值使用 `computed`，有外部副作用时再使用 `watch`。焦点和测量优先使用模板引用。组件卸载或项目切换时清理资源，忽略上一个项目的迟到响应。
- 共享服务和领域函数通过 TypeScript 声明输入、返回值、单位和失败条件。外部文件和 IPC 输入仍需运行时校验，静态类型不能代替边界校验。
- 模块内部使用相对路径，跨模块使用 `@/`。按需引入 Element Plus。保留样式加载顺序，公共设计变量和组件库覆盖放在 `desktop/src/style/`。
- 界面图标放在 `assets/icons/`，使用小写 kebab-case 的 SVG、PNG 或 WebP。同一名称只保留一种格式，`AppIcon` 通过不带扩展名的名称取图。Windows 打包图标单独由 `electron/icon.ico` 提供。

### 注释与 API 文档

注释用于说明类型、代码本身和测试无法表达的重要背景。写注释前先确认能否通过清晰的命名、拆分函数、类型或校验逻辑表达同一信息。注释应简短、准确，并与实现同时更新。

- 不注释显而易见的操作或逐行翻译代码，不重复函数名、参数类型和返回值等 TypeScript 已表达的信息。不要保留注释掉的代码。
- 对导出的领域 API、跨进程契约，以及存在特殊前置条件、数据格式约束、单位、边界或副作用的公共函数，使用 TSDoc (`/** ... */`) 说明调用者必须知道的行为。标清 ROM 地址的基准、偏移单位、合法范围、是否修改输入、失败时的行为。常规私有辅助函数无需 TSDoc。
- 在算法、ROM 映射或业务规则不直观时，注释其原因、来源或不变量，避免复述执行步骤。若规则来自 ROM 格式、外部协议或已确认的分析结果，注明可追溯的来源、版本或定位信息；不确定的推断须明确标为待验证。
- 注释已知限制、兼容性绕行、安全边界及可能误删数据的约束。说明为何必须这样处理、适用条件和可移除条件；问题修复后及时清理过时说明。
- 临时跟进项使用 `TODO(工单号): 具体事项`，并关联可追踪的工单。禁止无负责依据的 `TODO`、`FIXME`、`HACK` 或“以后处理”。没有工单时先明确任务和责任安排，不把它伪装为长期注释。
- 源码注释和面向开发者的 TSDoc 使用简体中文；接口标识符、协议字段名、ROM 术语原名和链接标题保留其标准写法。评审时确认读者能据此理解“为什么、依据什么、边界在哪里”，且说明没有与当前实现冲突。

```ts
/**
 * 将宝可梦编号和种族值字段转换为底版字节偏移。
 *
 * @param id 从 1 开始的物种编号。
 * @param field 底版中种族值字段的逻辑名称。
 * @returns 从 ROM 文件起点计算的字节偏移。
 * @throws {RangeError} 编号或字段不属于当前 ROM 配置时抛出。
 */
export function statOffset(id: number, field: PokemonStatKey): number
```

这个示例针对调用者需要的地址基准、编号起点和错误边界。若类型与上下文已经清楚表达这些约定，应省略重复注释。

### TypeScript 模块边界

根目录 `package.json` 通过 `"type": "module"` 声明编译后的 `.js` 使用 ES 模块。应用源码使用严格 TypeScript，`npm run typecheck` 对 Vue 模板、渲染层和 Node 层执行类型检查。`npm run check:structure` 拒绝业务源码中的 JavaScript 文件。

| 位置 | 后缀 | 导入和导出约定 |
| --- | --- | --- |
| `desktop/src/`、`electron/`、`shared/`、Node 开发脚本 | `.ts` | 使用 ESM 和显式类型导入；Vue SFC 使用 `<script setup lang="ts">` |
| Electron preload 源码 | `.cts` | 编译为 CommonJS `.cjs`，保持 Electron sandbox 兼容 |
| `scripts/check-structure.cjs` | `.cjs` | 编译前直接由 Node 执行，校验目录和源码后缀 |
| Vite、ESLint 配置 | `.ts`、`.mjs` | 使用显式 ESM 配置入口 |

根配置开启 `strict` 和 `noUncheckedIndexedAccess`。渲染进程通过 `desktop/tsconfig.json` 开启 `strictTemplates`，使用 `@/` 引用渲染层，使用 `@shared/` 引用跨进程契约。仅用于类型的依赖使用 `import type`，外部输入按 `unknown` 收窄。

`typescript`（Apache-2.0）负责 Node 侧编译，`vue-tsc`（MIT）检查组件和模板，`typescript-eslint`（MIT）检查源码，`@types/node`（MIT）提供 Node.js 20 声明。以上均为开发依赖，不随应用分发。

Node 脚本和 Electron 主进程通过根目录 `package.json` 的 `imports` 解析编译后的跨目录引用。`#core/`、`#electron/`、`#shared/` 分别指向 `output/node/` 下对应模块。`tsconfig.node.json` 将这些路径映射回源码以供检查。Node 层使用完整 `.js` 扩展名导入 TypeScript 源文件，编译后可由 Node.js 20.19 直接运行。

`desktop/src/core/` 同时由 Vite、Node.js 和 Electron 加载。Node 层内部导入使用带 `.js` 扩展名的相对路径，例如 `import { profile } from "../profiles/run-bun.js"`，对应编译后的运行文件。Electron 打包清单包含 `output/node/desktop/src/core/**/*.js`。`electron/paths.ts` 统一定位 `output/renderer/index.html`、应用图标和内置资源，调整目录时同步验证打包后的加载路径。

## 界面与交互

界面使用中文。宝可梦、技能和道具的编号用 `#` 前缀，与资源选择器保持一致。图标按钮提供 `title` 和 `aria-label`；键盘焦点必须可见，不可用的操作说明原因。

### 排版与主题变量

`desktop/src/style/index.scss` 按顺序引入基础变量、主题、Element Plus 适配和通用控件样式。视图样式直接使用 CSS 变量，组件内只定义自己的布局尺寸。下表中的数值为当前默认值，调整时修改变量定义。

| 用途 | 变量 | 当前取值或用法 |
| --- | --- | --- |
| 菜单、列表、标签、输入框和面板正文 | `--font-body` | 13px，由根元素和表单控件继承 |
| 导航短标签、快捷键、计数、状态栏 | `--font-caption` | 12px，快捷键和计数配合 `--font-mono` |
| 分组标题、资源名称、关于页产品名 | `--font-heading`、`--font-title`、`--font-display` | 14、16、20px，标题使用 `--weight-semibold` |
| 间距和控件 | `--space-1` 至 `--space-4`、`--space-6`、`--row-height`、`--panel-header-height` | 4、8、12、16、24px 间距，列表行高 30px，面板标题和标签栏高 36px |
| 属性表单 | `--field-height`、`--form-section-gap`、`--form-column-gap` | 单行最小高度 34px，组间距 16px，常规双列间距 24px；按编辑区实际宽度折行 |
| 单行控件 | `--control-height`、`--radius-control`、`--surface-control`、`--border-control` | 高 26px，圆角 2px，背景和边框随主题切换 |
| 背景 | `--surface-canvas`、`--surface-chrome`、`--surface-panel`、`--surface-raised` | 对应工作区、窗口栏、侧面板、浮层 |
| 标题栏 | `--titlebar-height` | 38px，与 Windows 原生窗口按钮高度一致。弹窗遮罩覆盖整个窗口以拦截点击，仅在标题栏下方变暗。 |
| 文本和状态 | `--text-primary`、`--text-secondary`、`--text-muted`、`--accent` | 主文本、次文本、辅助文字、链接和修改标记。悬停用 `--surface-hover`，选中用 `--surface-selected`，焦点边框用 `--focus-border`，键盘焦点轮廓用 `--focus-ring` |

`_controls.scss` 统一设置原生输入框、文本域和下拉列表。组合搜索框的外层和可搜索选择按钮复用 `.editor-control`，焦点进入内部输入框时只高亮外层边框。编辑模块内的文字操作按钮只显示文字，不附加图标。复用 `.editor-action`，主要操作追加 `.primary`。图标工具按钮使用 `.icon-button`，切换按钮用 `aria-pressed` 表示状态。模块内按需设置宽度、排列和多行文本高度。

工作区分组标题复用 `.editor-group-heading`。可单独还原的字段使用 `EditorField`，传入工程值、底版值和可选的原值显示文本。按实际值判断修改，不比较译名或格式化结果。`RestoreButton` 只在对应范围与底版有差异时显示，保存工程不影响显示，忙碌时禁用并降低不透明度。字段、交换行、地图连接、野生遭遇槽位和属性克制单元格使用 `variant="icon"`，箭头统一使用 `--accent`，预留按钮位置以避免布局跳动。其他还原按钮和菜单项使用纯文字「还原」，用悬浮提示说明范围。

`EditorGroup` 在组内有差异时显示「已修改」，折叠时也应可见。对比开关只影响展示，不写入工程或撤销历史。

`use-theme.ts` 在 Vue 挂载前从本地存储 `rb-studio.theme` 读取偏好，通过 `html[data-theme]` 切换颜色。默认深色，无法读取或值无效时回退深色。弹窗挂载到 `body` 后仍继承根变量。`_element-plus.scss` 集中映射按需引入的组件样式。

新增主题时，补全 `_themes.scss` 中的语义颜色和 `color-scheme`，同时更新 `shared/ipc/desktop.ts` 的主题类型、主题选择、偏好校验和 `electron/window-options.ts` 的窗口配色。检查两侧面板、搜索框焦点、选中行、弹窗和原生窗口按钮，普通文字与背景对比度建议至少为 4.5:1。

## 状态和数据所有权

| 状态 | 所有者 | 失效时机 |
| --- | --- | --- |
| 输入焦点、浮层、局部筛选 | 使用该状态的组件或最近的共同父组件 | 组件卸载或用户清空 |
| 模块、资源选择和打开的标签 | `useWorkspaceTabs` | 切换资源或关闭标签，成功切换工程时清空标签 |
| 两侧面板可见性 | `studio` 入口 | 用户重置布局或窗口关闭 |
| 当前工程和忙碌状态 | 外壳 `useProject` | 关闭或成功切换项目 |
| 净差异、上次保存快照与撤销历史 | 唯一 `ProjectSession` | 成功切换或确认关闭项目 |
| 只读底版、已授权工程路径和磁盘快照 | 主进程每个窗口的 `createProjectFiles` | 窗口销毁，工程路径在成功切换或另存时更新 |

新增共享状态时明确谁初始化、谁能写、何时清理。视图只读取需要的摘要，避免深度响应式包装完整 ROM 或在各编辑器维护副本。解析和渲染耗时通过代表性样本测量，评审时记录样本规模、耗时和界面响应情况。

错误在发生处保留原因，在服务边界转换为稳定错误码，在界面给出可执行的恢复建议。日志记录操作、阶段和错误码，排除 ROM 内容、个人路径和凭据。不要跨进程传递底层异常堆栈或任意命令执行入口。

## ROM 功能接入条件

资源由 Studio 独立维护。Git 将 `resources/rom/base.gba` 作为二进制文件跟踪，应用只读加载。物种、技能和道具原文均从 ROM 解码，渲染层的中文翻译只用于显示和检索。物种译名先匹配原文，同名形态再按编号查找，未命中时回退原文。开发、构建和运行均不读取同级项目。`npm run verify:resources` 与桌面端共用 `loadBase()`，检查底版指纹和数据表。`npm run pack` 和 `npm run dist` 在打包前自动执行检查，缺少文件或校验失败时停止。新增资源时同步更新打包清单，避免把其他本地文件打入应用。

1. 导入先构建候选项目，校验版本、长度、指针范围、对齐和终止符。全部通过后替换当前项目。失败或取消时保留旧项目及未保存修改。
2. 写入前统一计算变更范围，通过项目级分配器检查容量、保留区和重叠。新增数据与指针更新属于同一次操作，失败时回滚全部变更。
3. 修改成功后统一更新撤销记录和脏标记。批量修改先展示影响范围并确认。撤销后校验字节和分配记录均恢复。
4. 导出时复制内存中的只读底版并应用当前净差异，写入后回读校验。替换已有目标时需用户确认，先在同目录完成临时文件写入及校验。只有保存工程成功时才更新保存快照。磁盘错误或取消时保留内存修改和原始文件。
5. 自动化测试使用合成字节样本，覆盖正常读写、边界值、截断、空间不足、失败回滚和导出后重读。仓库只收录指定底版，其他 ROM 保留在本地。禁止将 ROM 写入日志或公开附件，外部分发前核实授权。

## 文档维护

[开发日志](../../CHANGELOG.md)按版本归档模块明细，[发布记录](../../RELEASES.md)遵循[更新日志维护](README.md#更新日志维护)的分组和日期约定。历史记录描述当时的工程兼容性。格式升级时说明影响范围、保存与回退方式、需复核的字段和原因。内置摘要使用构建时校验的纯文本，远端更新说明仅提取标题、段落和列表文字，通过 Vue 插值展示。外部链接由已知项目地址和校验后的版本号构造。

按读者任务更新[文档中心](../README.md)中的对应页面。操作步骤放在使用指南，命令和约束放在开发文档，字段与接口放在技术参考。其他页面通过相对链接引用，不复制整份表格。更新文档路径时同步检查链接、标题锚点和图片。

### 文档图片

文档图片随 Git 维护，不参与 Electron 打包。界面运行时资源仍放在 `desktop/src/assets/`，内置数据仍放在 `resources/`。

| 目录 | 用途 | 文件名示例 |
| --- | --- | --- |
| `docs/assets/images/` | 标志、横幅等通用图片 | `logo.svg`、`banner.png` |
| `docs/assets/screenshots/` | 按模块存放[自动截图](README.md#更新文档截图) | `workspace/overview-dark.png`、`pokemon/pokedex.png` |
| `docs/assets/diagrams/` | 架构图、流程图 | `architecture.svg`、`project-workflow.svg` |

- 文件名使用小写英文和短横线，路径大小写与文件名一致。更新同一张图时沿用原文件名，由 Git 保留历史版本。
- 图片相对当前 Markdown 文件引用，并填写替代文本。例如同一张截图在根目录 `README.md` 中写作 `![工作区](docs/assets/screenshots/workspace/layout.png)`，在 `docs/user-guide.md` 中写作 `![工作区](assets/screenshots/workspace/layout.png)`。
- 架构、流程和时序图优先使用 GitHub 支持的 Mermaid 代码块，图和正文在同一文件中维护。单独绘制的矢量图放在 `diagrams/`。
- 同组截图统一窗口尺寸、缩放比例和主题。提交前检查可读性，避免暴露用户名、本地路径或未获授权的内容。
