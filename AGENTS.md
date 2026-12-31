# RB Studio 项目开发规范

本文件适用于 `rb-studio/` 及其全部子目录。若与上层目录或系统级指令冲突，以上层指令为准。

## 项目定位

RB Studio 是独立的 Run&Bun 桌面编辑器。以本仓库代码、测试和底版配置为依据。开发、构建和运行均不得依赖其他工程。当前功能见[使用指南](docs/user-guide.md)，不得把未实现的功能描述为已完成。

## 规范优先级

- 本文件是 `rb-studio/` 的强制开发约束；更深层目录中的 `AGENTS.md` 可以补充或收紧规则。
- [文档中心](docs/README.md) 按任务导航。新增目录、命令、环境变量、IPC 通道、外部依赖或构建产物时，必须同步更新相关文档。

| 修改范围 | 对应文档 |
| --- | --- |
| 目录与模块边界 | [项目结构](docs/development/project-structure.md) |
| 编码、主题、状态和 ROM 操作 | [工程规范](docs/development/standards.md) |
| 工程保存、兼容性和导出 | [工程格式](docs/reference/project-format.md) |
| 进程通信与图片交换 | [IPC 契约](docs/reference/ipc.md) |
| 命令、测试与发布 | [开发与构建](docs/development/README.md) |
| 用户操作变化 | [使用指南](docs/user-guide.md)及对应模块说明、[开发记录](docs/changelogs/unreleased.md) |

## 技术栈

- Electron 39
- TypeScript 6，严格模式，使用 vue-tsc 检查模板
- Vue 3
- Vite 7
- Element Plus，按需引入
- Sass
- ESLint 9
- electron-builder

Node.js 要求 `>= 20.19.0`。项目根目录提供 `.nvmrc`，使用 nvm 时先执行：

```powershell
nvm use 20.19.3
```

## 目录职责

预留目录用 `.gitkeep` 保留，加入首个实际文件后移除占位文件。新增业务目录随需求创建。

### 目录使用规则

- 文档图片统一放在 `docs/assets/`，应用代码不得依赖文档图片，命名与引用见[文档图片规范](docs/development/standards.md#文档图片)。
- 通用组件放在 `desktop/src/components/`，模块专属组件放在 `views/<模块名>/components/`。
- Vue 组合式函数按 `use-*.ts` 命名并导出 `useXxx`。模块私有逻辑放在 `views/<模块名>/composables/`，跨模块复用后提取到 `desktop/src/composables/`。
- `desktop/src/services/` 负责用例编排和桌面桥接。`electron/ipc/` 注册通道并校验请求，`electron/services/` 负责文件读写和系统调用。
- 页面状态留在视图内，跨页面且需要独立生命周期的状态放入 `stores/`。ROM 字节、分配和撤销记录由 `core/` 中的项目会话管理。
- `core/` 不得导入 Vue、Element Plus、Electron 或浏览器 DOM，确保规则可独立测试。
- `utils/` 必须是无状态、可复用的纯函数；涉及 ROM、项目或模块规则的代码必须放入 `core/`。
- `views/<模块名>/index.vue` 是模块唯一公开入口。跨模块通过 props、emits、services 或 stores 通信。
- 不创建无职责的 `common`、`misc`、`helpers`、`temp` 目录；无法归类的代码先补充职责说明再落盘。

`shared/ipc/desktop.ts` 维护跨进程接口、命令和结果类型。`scripts/` 用于开发、验证和生成发布说明，不包含在最终安装包中。Git 仅跟踪只读底版 `resources/rom/base.gba`，更新底版时须同步核对版本配置并执行 `npm run verify:resources`。宝可梦名称从底版读取，`desktop/src/assets/translations/zh-CN/pokemon.json` 仅供显示和检索。

## 架构边界

- Vue 组件负责交互和展示，不得直接操作 ROM 字节。
- `App.vue` 只负责引入 `views/` 中的顶层页面，不直接引入业务组件。
- 外壳、页面和业务模块统一放在 `views/<模块名>/`，不要把单例页面放进 `components/`。
- 每个模块的样式放在 `views/<模块名>/style/index.scss`，全局变量、重置和 Element Plus 覆盖保留在 `desktop/src/style/`。
- ROM 读写、指针换算、空闲空间分配和数据结构解析必须放在 `core/`。
- 所有数据写入都应经过统一的项目服务，便于脏标记、撤销、重做和导出。
- 所有模块必须共用同一个空闲空间管理器，禁止自行向后分配，避免写入区域重叠。
- 多个编辑器共用同一份内存 ROM，不得为每个页面复制独立 ROM。
- 数据模型应保留 ROM 中的原始偏移、指针和长度，写入前必须校验范围和合法性。
- ROM 字段含义和偏移以当前底版配置为准。用合成样本做自动化回归，用真实底版验证兼容性。
- 视图通过 `desktop/src/services/` 访问桌面能力，不得拼接 IPC 通道名或直接调用 `window.RBStudioDesktop`。
- IPC 请求和响应必须有稳定的命名、参数校验、错误码和版本策略；新增通道必须同步登记文档。
- 共享状态进入 `stores/` 前必须说明所有者、生命周期和清理时机；临时 UI 状态优先留在模块入口或子组件内。

## Electron 安全

- 保持 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`。
- 渲染进程不得直接访问 `fs`、`path`、`process` 或任意 Node API。
- 使用编译后的 `preload.cjs` 暴露最小化、具名 API；源码为 `preload.cts`。
- 不得向渲染进程暴露原始 `ipcRenderer`。
- IPC 通道必须使用固定白名单，并在主进程校验参数。
- 文件和目录操作由主进程完成，限制到用户明确选择的 ROM、备份或导出路径。
- 禁止加载远程页面；外部链接只能通过系统浏览器打开。

## 窗口与标题栏

- Windows 使用 `titleBarStyle: "hidden"` 和 `titleBarOverlay`。
- `titleBarOverlay` 高度为 `38px`，必须与应用标题栏高度一致。
- 标题栏设置为拖动区域，菜单和按钮设置为 `no-drag`。
- 右侧保留 `150px`，避免自定义按钮与 Windows 最小化、最大化、关闭按钮重叠。
- 主进程与 `scripts/smoke.ts` 应共用 `electron/window-options.ts`，不要在多个位置复制窗口配置。

## 界面约定

- 保持桌面编辑器风格，而不是后台管理页面。
- 默认使用深色主题，同时支持浅色主题。保持紧凑间距、停靠面板和多文档标签布局。
- 主要编辑区域应尽可能大，辅助信息放入左右面板。
- 图标资源统一放在 `desktop/src/assets/icons/`，使用 SVG、PNG 或 WebP 图片格式。
- 图标通过 `AppIcon` 按文件名引用，不在组件中内联 SVG path，不使用 emoji 作为功能图标。
- 所有图标按钮必须提供 `title` 和 `aria-label`。
- 可交互元素必须有可见焦点状态。
- 中文界面文案，英文代码标识符。
- 修改现有界面时保持结构、命名和视觉语言一致，不为小改动重写整页。
- 全局样式由 `desktop/src/style/index.scss` 引入。基础尺寸和排版在 `_tokens.scss`，主题颜色在 `_themes.scss`，Element Plus 适配在 `_element-plus.scss`。
- 视图和组件通过语义变量设置颜色、字号和间距。新增主题色需同时覆盖深浅两套主题，详见[排版与主题变量](docs/development/standards.md#排版与主题变量)。
- 数据视图应覆盖适用的加载、空数据、成功和失败状态。不可用操作提供禁用原因。
- 异步提交需防止重复写入，提供进度或忙碌状态和可见的错误反馈。

## 编码规范

- 使用 UTF-8 无 BOM，保留现有 LF 换行。
- TypeScript 和 Vue 使用 2 空格缩进、双引号、不写分号。
- 根包声明 `"type": "module"`。应用源码统一使用 `.ts`、严格类型检查和 ESM；preload 源码使用 `.cts`，编译为隔离的 CommonJS 文件。Vite 与 ESLint 配置使用 `.ts` / `.mjs`。
- Vue 组件使用 `<script setup lang="ts">` 和类型化的 props、emits。领域类型随实现维护，外部输入按 `unknown` 校验后使用。
- 组件名使用多单词 PascalCase。
- 通用组件目录使用 kebab-case，入口文件为 `index.vue`；模块内部子组件使用 kebab-case 的 `.vue` 文件。
- Vue 渲染层使用 `@/` 指向 `desktop/src/`、`@shared/` 指向共享契约。Node 脚本和 Electron 主进程跨目录加载业务模块时使用 `#core/`，引用 Electron 模块时使用 `#electron/`。类型检查别名由 TypeScript 配置定义，运行时别名由根包 `imports` 映射至 `output/node/`。
- Element Plus 继续按需引入，不要恢复 `app.use(ElementPlus)` 和整包 CSS。
- 保持最小差异，不因局部修改重新格式化无关文件。
- 注释按[注释与 API 文档](docs/development/standards.md#注释与-api-文档)执行：记录必要背景、依据、边界和副作用，不复述代码；临时事项必须关联工单。注释随实现变更维护。
- 不要添加版权或许可证头。
- import 按第三方依赖、别名路径、相对路径分组。保留有副作用的导入顺序，尤其是组件库和全局样式。
- 使用 `const` 优先、严格相等和显式错误处理。避免隐式全局变量、空的 `catch` 和无说明的规则豁免。
- 异步函数必须明确处理成功和失败；错误需保留原始原因并转换为用户可理解的消息。
- DOM 查询只允许用于焦点、测量和 Electron 必要集成；优先使用 Vue ref、props、emits 和生命周期。
- CSS 类名使用组件或模块前缀，避免在全局样式中使用过于通用的选择器；颜色、间距和层级优先使用变量。
- 不在组件中重复定义模块清单、命令名、IPC 通道名和业务常量，统一放入 `constants/` 或对应领域模块。

## 数据安全

- 只读加载内置底版并校验 SHA-256。保存 `.rbproj` 写入格式标识、版本、底版指纹与净差异。导出 `.gba` 时允许用户确认替换目标文件，保留未保存状态。新增字段同步更新格式校验、导出映射和测试。
- 执行批量修改、随机化或破坏性操作前必须确认。
- 导入和导出失败时必须保留当前内存项目，不得清空用户修改。
- 修改 ROM 结构前检查容量、对齐、指针和终止符。
- 数据备份与修改记录应使用可版本化格式。

## 验证要求

修改代码后执行以下命令，依次检查目录、ESLint、类型与生产构建、工程测试和桌面启动。

```powershell
npm run check
```

涉及 Electron 主进程、窗口配置或打包配置时，还应执行：

```powershell
npm run pack
```

涉及安装包、便携版或发布配置时，执行：

```powershell
npm run dist
```

`npm test` 已纳入 `npm run check`。新增 ROM 解析模块时，用合成字节样本做可重复验证，真实 ROM 仅用于本地兼容性验证。

测试分层和质量门禁详见[验证与评审](docs/development/README.md#自动检查与人工评审)。新增测试后，测试命令必须纳入 `package.json`，不能依赖开发者手工执行隐含步骤。

## Git 分支管理（强制）

每次修改前执行 `git status -sb` 和 `git branch -vv`，确认当前分支、上游、领先或落后情况及已有改动。按[分支与版本策略](docs/development/README.md#分支与版本策略)选择工作分支。

| 任务 | 分支示例 | 从何处分出 | 合并目标 |
| --- | --- | --- | --- |
| 新增功能 | `feature/move-animation` | `develop` | `develop` |
| 常规修复（含样式和交互问题） | `fix/move-effect-dropdown` | `develop` | `develop` |
| 代码重构 | `refactor/editor-layout` | `develop` | `develop` |
| 文档与规范 | `docs/branch-policy` | `develop` | `develop` |
| 发布准备（版本号、日志、验证） | `release/1.0.0` | `develop` | `develop`，稳定版再由 `develop` 合入 `main` |
| 已发布版本的紧急修复 | `hotfix/project-save` | `main` | `main`，随后同步到 `develop` |

- `main` 用于稳定发布，`develop` 用于集成。禁止直接在这两个长期分支上开发或修复，即使只改一行样式也应使用工作分支。
- 仅 `release/<主.次.修订>` 使用版本号命名。正式版在 `main` 的已验证合并提交上创建注释标签，禁止移动已发布标签。按[发布更新](docs/development/README.md#发布更新)复核产物、资源分发授权和更新通道后再公开发布。
- 每个工作分支只处理一个可独立验收的任务，名称使用小写英文和连字符。同一任务的连续调整复用原分支。新任务先检查本地和远端跟踪分支，确认没有对应分支后，在获得创建分支的授权时按表自动创建并切换。需要授权时先向用户确认。
- 切换前核对未提交改动的归属。遇到可能覆盖或混入其他任务改动的情况，先与用户确认处理方式。禁止擅自丢弃、暂存或提交他人改动。
- 提交前执行适用的[验证要求](#验证要求)和 `git diff --check`。仅暂存本次任务相关改动，使用 `git diff --cached` 复核提交内容。
- 验证通过后，按用户明确授权的范围执行提交、推送和合并。仅要求提交时只做本地提交。推送工作分支后，通过 Pull Request 向表中目标分支发起合并。
- 合并后确认目标分支已包含本次改动，紧急修复还需确认已同步到 `develop`。确认工作分支无未合并改动后，按用户授权清理对应的本地和远端工作分支。

## 交付标准

- 日常按模块维护[未发布的更改](docs/changelogs/unreleased.md)。发布准备时按[更新日志维护](docs/development/README.md#更新日志维护)归档到 `docs/changelogs/X.Y.x/X.Y.Z.md`。当前候选版本已有归档时，直接补充该版本明细。通过 `npm run changelog:generate` 生成 [CHANGELOG.md](CHANGELOG.md) 索引。
- 内置更新日志和 GitHub 发布正文统一取自 [RELEASES.md](RELEASES.md)。当前工程格式读取 `document.ts` 的 `formatVersion`。修改记录后运行 `npm run check`，发布前生成并复核说明。
- 功能可启动、可构建、无 lint 错误。
- 未实现的功能明确标记为“待接入”。
- 文档与实现同步，使用相对链接复用说明。新增文档时更新[文档中心](docs/README.md)。
- 不提交 `node_modules/`、`output/` 或临时截图。
- 除非用户明确要求，不修改本仓库以外的工程。
- 使用 Git 时，提交前检查变更和未跟踪文件，排除敏感信息、指定底版以外的 ROM、工程文件、存档和备份。
- 改动 IPC、数据格式或写入行为时，说明兼容性、验证结果和恢复方案。
