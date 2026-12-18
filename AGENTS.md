# RB Studio 项目开发规范

本文件适用于 `rb-studio/` 及其全部子目录。若与上层目录或系统级指令冲突，以上层指令为准。

## 项目定位

RB Studio 是面向 `Pokemon Run&Bun` GBA ROM 的桌面综合编辑器，目标是把地图编辑和游戏数据编辑统一到一个应用中。

当前版本处于基础框架阶段：

- 已完成 Electron、Vue 3、Vite 桌面壳。
- 已完成菜单、模块导航、资源管理器、编辑工作区、属性检查器和状态栏。
- 已接入内置 Run&Bun 1.07 底版、差异工程、种族值编辑和 ROM 导出。任意 ROM 导入、地图渲染和其他业务字段待接入。
- 不得在文档或界面中把未实现的功能描述为已完成。

## 规范优先级

- 本文件是 `rb-studio/` 的强制开发约束；更深层目录中的 `AGENTS.md` 可以补充或收紧规则。
- `README.md` 说明项目使用方式。[工程规范](docs/engineering-standards.md) 说明分层、接口契约和验收标准。
- 新增目录、命令、环境变量、IPC 通道、外部依赖或构建产物时，必须同步更新相关文档。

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

## 常用命令

```powershell
npm install
npm run verify:resources
npm test
npm run dev
npm run vite
npm run check
npm run check:structure
npm run lint
npm run typecheck
npm run build:node
npm run build
npm run smoke
npm run pack
npm run dist
```

- `npm run dev` 同时启动 Vite 和 Electron。更改主进程或预加载脚本后重启开发进程。
- `npm run typecheck` 只检查类型。`npm run build:node` 将 Node 和 Electron 代码编译至 `output/node/`。`npm run build` 还会构建渲染层到 `output/renderer/`。
- `npm run verify:resources` 只读校验项目内的底版和 ROM 数据表，打包前自动执行。
- `npm run vite`：只启动浏览器预览。
- `npm run smoke`：加载构建产物并检查桌面壳是否正常渲染。
- `npm run pack` 生成 `output/release/win-unpacked`。
- `npm run dist` 在 `output/release/` 生成 NSIS 安装包和便携版。

## 目录职责

以下基础目录已创建，完整目录及实现状态见 [README](README.md#目录结构)。预留目录用 `.gitkeep` 保留，加入首个实际文件后移除该目录的占位文件。新增业务目录随需求创建。

```text
desktop/src/
├── assets/icons/   图标资源
├── components/     跨模块复用的通用组件
├── composables/    跨页面复用的 Vue 组合式逻辑
├── constants/      前端稳定常量和枚举
├── core/           与 Vue、Electron 无关的领域模型和业务规则
├── services/       前端应用服务和 IPC 调用封装
├── stores/         跨视图共享状态
├── style/          全局变量、重置和 Element Plus 覆盖
├── types/          渲染层共享类型、桥接与全局组件声明
├── utils/          无业务副作用的通用工具
└── views/          页面和业务模块
    └── <模块名>/
        ├── index.vue       模块入口
        ├── components/     模块内部子组件
        ├── composables/    模块私有组合式函数
        └── style/
            └── index.scss  模块样式
```

### 目录使用规则

- 通用组件放在 `desktop/src/components/`，模块专属组件放在 `views/<模块名>/components/`。
- Vue 组合式函数按 `use-*.ts` 命名并导出 `useXxx`。模块私有逻辑放在 `views/<模块名>/composables/`，跨模块复用后提取到 `desktop/src/composables/`。
- `desktop/src/services/` 负责用例编排和桌面桥接。`electron/ipc/` 注册通道并校验请求，`electron/services/` 负责文件读写和系统调用。
- 页面状态留在视图内，跨页面且需要独立生命周期的状态放入 `stores/`。ROM 字节、分配和撤销记录由 `core/` 中的项目会话管理。
- `core/` 不得导入 Vue、Element Plus、Electron 或浏览器 DOM，确保规则可独立测试。
- `utils/` 必须是无状态、可复用的纯函数；涉及 ROM、项目或模块规则的代码必须放入 `core/`。
- `views/<模块名>/index.vue` 是模块唯一公开入口。跨模块通过 props、emits、services 或 stores 通信。
- 不创建无职责的 `common`、`misc`、`helpers`、`temp` 目录；无法归类的代码先补充职责说明再落盘。

```text
electron/
├── main.ts         主进程入口和窗口生命周期
├── paths.ts        主进程和测试共用的运行时路径
├── preload.cts     受限的渲染进程桥接
├── window-options.ts 主进程和测试共用的窗口配置
├── ipc/             IPC 通道、参数校验和处理器
└── services/        文件读写和系统能力

scripts/
├── verify-resources.ts 校验内置资源
├── project.test.ts     工程会话与文件保护测试
├── check-structure.cjs 模块、组件和图标目录检查
├── launch-electron.ts  开发期 Electron 启动包装器
└── smoke.ts            构建产物渲染检查
```

`shared/ipc/desktop.ts` 维护跨进程接口、命令和结果类型。`scripts/` 仅用于开发验证，不包含在最终安装包中。`check-structure.cjs` 在编译前由 Node 直接运行。

`desktop/src/core/` 按以下领域组织。`profiles/`、`project/` 和 `pokemon/` 已接入，其余预留。主进程与页面共享的纯领域模块使用 `.ts`，内部使用带 `.js` 扩展名的相对导入以匹配编译产物。

```text
desktop/src/core/
├── rom/          ROM 字节读写和空闲空间管理
├── project/      项目状态、脏标记和撤销记录
├── profiles/     Run&Bun 版本、地址和结构配置
├── map/          地图头、布局、连接和元数据
├── event/        NPC、传送、坐标和背景事件
├── tileset/      图块、调色板和渲染资源
├── wild/         野生遭遇
├── pokemon/      宝可梦数据
├── script/       脚本解析
└── text/         GBA 文本编解码
```

`rb-studio` 独立开发、构建和运行。旧工具仅供迁移时参考，代码、脚本和打包清单不得依赖其他项目的目录或文件。底版放在 `resources/rom/base.gba`，本地维护且不入库。宝可梦名称从底版读取，`desktop/src/assets/translations/zh-CN/pokemon.json` 仅供显示和检索。

## 架构边界

- Vue 组件负责交互和展示，不得直接操作 ROM 字节。
- `App.vue` 只负责引入 `views/` 中的顶层页面，不直接引入业务组件。
- 外壳、页面和业务模块统一放在 `views/<模块名>/`，不要把单例页面放进 `components/`。
- 每个模块的样式放在 `views/<模块名>/style/index.scss`，全局变量、重置和 Element Plus 覆盖保留在 `desktop/src/style/`。
- ROM 读写、指针换算、空闲空间分配和数据结构解析必须放在 `core/`。
- 所有数据写入都应经过统一的项目服务，便于脏标记、撤销、重做和导出。
- 空闲空间管理器必须作为全局唯一入口。不得在不同模块中自行向后分配，避免与 `rb-map-editor`、`rb-editor-tool` 已使用的区域重叠。
- 多个编辑器共用同一份内存 ROM，不得为每个页面复制独立 ROM。
- 数据模型应保留 ROM 中的原始偏移、指针和长度，写入前必须校验范围和合法性。
- 迁移 C# 业务规则时，以 `../rb-editor-tool/Model`、`Dict` 和 `Util` 为规则参考，并用真实 ROM 验证读取结果。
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
- 视图和组件通过语义变量设置颜色、字号和间距。新增主题色需同时覆盖深浅两套主题，详见[排版与主题变量](docs/engineering-standards.md#排版与主题变量)。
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
- 注释按 [工程规范的注释与 API 文档](docs/engineering-standards.md#注释与-api-文档) 执行：记录必要背景、依据、边界和副作用，不复述代码；临时事项必须关联工单。注释随实现变更维护。
- 不要添加版权或许可证头。
- import 按第三方依赖、别名路径、相对路径分组。保留有副作用的导入顺序，尤其是组件库和全局样式。
- 使用 `const` 优先、严格相等和显式错误处理。避免隐式全局变量、空的 `catch` 和无说明的规则豁免。
- 异步函数必须明确处理成功和失败；错误需保留原始原因并转换为用户可理解的消息。
- DOM 查询只允许用于焦点、测量和 Electron 必要集成；优先使用 Vue ref、props、emits 和生命周期。
- CSS 类名使用组件或模块前缀，避免在全局样式中使用过于通用的选择器；颜色、间距和层级优先使用变量。
- 不在组件中重复定义模块清单、命令名、IPC 通道名和业务常量，统一放入 `constants/` 或对应领域模块。

## 数据安全

- 只读加载内置底版并校验 SHA-256。保存 `.rbproj` 只写版本和净差异，导出始终生成新 `.gba`，不清除未保存状态。新增字段同步更新格式校验、导出映射和测试。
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

测试分层和质量门禁详见 `docs/engineering-standards.md`。新增测试后，测试命令必须纳入 `package.json`，不能依赖开发者手工执行隐含步骤。

## 交付标准

- 功能可启动、可构建、无 lint 错误。
- 未实现的功能明确标记为“待接入”。
- 新增目录或命令时同步更新 `README.md`。
- 不提交 `node_modules/`、`output/` 或临时截图。
- 不修改 `../rb-map-editor`、`../rb-editor-tool` 等参考项目，除非用户明确要求。
- 使用 Git 时，提交前检查变更和未跟踪文件，排除敏感信息、本地 ROM、存档和备份。
- 改动 IPC、数据格式或写入行为时，说明兼容性、验证结果和恢复方案。
