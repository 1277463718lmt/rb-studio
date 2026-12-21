# RB Studio 工程规范

适用于 Electron 主进程、预加载脚本、Vue 渲染进程和开发脚本。当前已接入桌面外壳、工程文件、种族值与道具编辑、ROM 导出。下文把已启用的自动检查、人工评审项和后续业务接入条件分开说明。

## 1. 新增模块时如何放文件

以现有 `desktop/src/views/studio/` 为例，`App.vue` 只装配顶层视图。`studio` 管理窗口内的布局和模块选择，通过 `@/views/workspace/index.vue` 装配工作区。

```text
views/studio/
├── index.vue
├── components/
│   ├── studio-titlebar.vue
│   ├── studio-explorer.vue
│   └── …
├── composables/
└── style/
    └── index.scss
```

`studio` 和 `workspace` 使用相同的目录布局。下表路径相对于 `desktop/src/`。完整目录和预留状态见 [README](../README.md#目录结构)。

| 代码职责 | 放置位置 | 评审时确认 |
| --- | --- | --- |
| 模块装配、页面状态、事件协调 | `views/<模块名>/index.vue` | 其他模块仅引用此入口，禁止读取内部组件或样式 |
| 模块专属组件 | `views/<模块名>/components/*.vue` | 文件用 kebab-case，组件名用多词 PascalCase |
| 模块样式 | `views/<模块名>/style/index.scss` | 由入口引入，按根类或组件前缀隔离。弹窗传送至 body 时使用独立类名 |
| 仅供一个模块使用的组合式逻辑 | `views/<模块名>/composables/use-*.ts` | 导出 `useXxx`，释放监听、定时器和订阅 |
| 通用 UI | `components/<组件名>/index.vue` | 接口与具体业务无关，跨模块复用。需要全局注册时统一在 `components/index.ts` 处理 |
| 公共组合式逻辑 | `composables/use-*.ts` | 跨视图复用，不引用特定页面的私有实现 |
| 公共常量与枚举 | `constants/` | 只放跨模块共享的稳定值。ROM 版本和地址配置放入 `core/profiles/` |
| 共享类型 | `types/`、`shared/` | 集中描述跨模块 TypeScript 契约。局部类型随实现维护 |
| 通用工具 | `utils/` | 只依赖输入参数，领域计算放入对应的 `core/` 子目录 |
| 跨视图共享状态 | `stores/` | 明确状态的所有者、写入入口和清理时机，避免复制 ROM 字节 |
| 桌面能力和应用用例 | `services/*.ts` | 集中访问预加载桥接、协调领域操作和转换外部错误 |
| ROM 领域逻辑 | `core/<领域>/` | 主进程与页面共享纯 `.ts` 模块，输入和输出可脱离窗口构造和测试 |

预留目录使用 `.gitkeep` 保留，加入首个实际文件时移除占位文件。其余目录随首个使用场景创建。优先把代码留在所属模块，出现稳定的跨模块需求后，再提取共享组件、组合式函数或工具。通用组件和服务不能反向依赖 `views/`。禁止通过公共导出文件绕开模块边界。

活动栏切换模块，资源管理器展示和筛选当前模块的资源。外壳统一维护选中对象并同步给资源管理器、工作区和属性检查器。工作区通过 `views/workspace/components/workspace-tabs.vue` 展示当前资源名称，资源标识由模块和对象编号组成。`pokemon-stats.vue` 读取会话并向外壳提交字段编辑意图。

## 2. TypeScript、Vue 和样式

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
 * @param id 从 1 开始的全国图鉴编号。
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

### 排版与主题变量

`desktop/src/style/index.scss` 按顺序引入基础变量、主题、Element Plus 适配和通用控件样式。视图样式直接使用 CSS 变量，组件内只定义自己的布局尺寸。下表中的数值为当前默认值，调整时修改变量定义。

| 用途 | 变量 | 当前取值或用法 |
| --- | --- | --- |
| 菜单、列表、标签、输入框和面板正文 | `--font-body` | 13px，由根元素和表单控件继承 |
| 导航短标签、快捷键、计数、状态栏 | `--font-caption` | 12px，快捷键和计数配合 `--font-mono` |
| 窗口品牌、对话框标题、关于页产品名 | `--font-heading`、`--font-display` | 14px 和 20px，标题使用 `--weight-semibold` |
| 间距和控件 | `--space-1` 至 `--space-4`、`--row-height`、`--panel-header-height` | 4、8、12、16px 间距，列表行高 30px，面板标题和标签栏高 36px |
| 单行控件 | `--control-height`、`--radius-control`、`--surface-control`、`--border-control` | 高 26px，圆角 2px，背景和边框随主题切换 |
| 背景 | `--surface-canvas`、`--surface-chrome`、`--surface-panel`、`--surface-raised` | 对应工作区、窗口栏、侧面板、浮层 |
| 文本和状态 | `--text-primary`、`--text-secondary`、`--text-muted`、`--accent` | 主文本、次文本、辅助文字、链接和修改标记。悬停用 `--surface-hover`，选中用 `--surface-selected`，焦点边框用 `--focus-border`，键盘焦点轮廓用 `--focus-ring` |

`_controls.scss` 统一设置原生输入框、文本域和下拉列表。组合搜索框的外层和可搜索选择按钮复用 `.editor-control`，焦点进入内部输入框时只高亮外层边框。操作按钮复用 `.editor-action`，主要操作追加 `.primary`。模块内按需设置宽度、排列和多行文本高度。

`use-theme.ts` 在 Vue 挂载前从本地存储 `rb-studio.theme` 读取偏好，通过 `html[data-theme]` 切换颜色。默认深色，无法读取或值无效时回退深色。弹窗挂载到 `body` 后仍继承根变量。`_element-plus.scss` 集中映射按需引入的组件样式。

新增主题时，补全 `_themes.scss` 中的语义颜色和 `color-scheme`，同时更新 `shared/ipc/desktop.ts` 的主题类型、主题选择、偏好校验和 `electron/window-options.ts` 的窗口配色。检查两侧面板、搜索框焦点、选中行、弹窗和原生窗口按钮，普通文字与背景对比度建议至少为 4.5:1。

## 3. 状态和数据所有权

| 状态 | 所有者 | 失效时机 |
| --- | --- | --- |
| 输入焦点、浮层、局部筛选 | 使用该状态的组件或最近的共同父组件 | 组件卸载或用户清空 |
| 活动模块、两侧面板可见性 | `studio` 入口 | 用户重置布局或窗口关闭 |
| 当前工程、选中资源和忙碌状态 | 外壳 `useProject` | 关闭或成功切换项目 |
| 净差异、上次保存快照与撤销历史 | 唯一 `ProjectSession` | 成功切换或确认关闭项目 |
| 只读底版、已授权工程路径和磁盘快照 | 主进程每个窗口的 `createProjectFiles` | 窗口销毁，工程路径在成功切换或另存时更新 |

新增共享状态时明确谁初始化、谁能写、何时清理。视图只读取需要的摘要，避免深度响应式包装完整 ROM 或在各编辑器维护副本。解析和渲染耗时通过代表性样本测量，评审时记录样本规模、耗时和界面响应情况。

## 4. Electron 和 IPC 契约

`shared/ipc/desktop.ts` 定义桥接方法、工程命令、响应和错误码。`desktop/src/services/desktop.ts` 读取预加载脚本公开的 Electron 版本。浏览器预览缺少桥接时显示预览状态。主进程保留文件和系统权限，渲染进程只消费具名能力。

窗口主题通过 `setWindowTheme(theme)` 发送单向通知 `window:theme:v1`。`electron/ipc/window-theme.ts` 仅接受当前窗口主框架发出的 `dark` 或 `light`，忽略无效请求。主进程从窗口配置取色，更新窗口背景和 Windows 标题栏按钮。浏览器预览只应用页面主题。

工程 IPC 仅接受当前窗口主框架发出的请求。主进程通过原生对话框取得路径。桥接不接收路径或任意字节，主进程按下表校验参数和工程内容。

| 通道 | 桥接方法 | 成功结果 |
| --- | --- | --- |
| `project:create:v1` | `createProject()` | 新建空工程，返回文件名、物种、道具、技能、属性克制表、世界数据、训练家、对象形象、含事件和连接的地图记录、野生遭遇表和工程文档 |
| `project:open:v1` | `openProject()` | 校验后返回与新建工程相同结构的 `SessionData` |
| `project:close:v1` | `closeProject(unsaved)` | 已保存时传 `null`，有未保存修改时传工程文档并提示保存、不保存或取消。成功后释放活动工程和底版缓存，返回文件名。取消或保存失败时保留会话 |
| `project:save:v1` | `saveProject(document)` | 更新活动工程，返回文件名 |
| `project:save-as:v1` | `saveProjectAs(document)` | 新建副本并切换活动路径，返回文件名 |
| `project:export:v1` | `exportRom(document)` | 导出到新文件，返回文件名，保留工程状态 |
| `project:script:v1` | `previewScript(request)` | 仅限活动工程。校验 `document`、`map`、`kind`、`slot`，在内存构建导出结果，解析事件脚本或 `address` 指定的跳转目标。单页最多 128 条指令，不落盘、不执行脚本 |
| `project:import-artwork:v1` | `importItemArtwork()` | 选择单个 ZIP，校验并返回文件名和 `artwork`，由当前会话记录一次图标编辑 |
| `project:export-artwork:v1` | `exportItemArtwork(id, artwork)` | 校验道具编号和当前图标，独占创建 ZIP 并返回文件名，保留工程状态 |
| `project:import-pokemon-artwork:v1` | `importPokemonArtwork(id)` | 校验物种编号，按底版帧数解析 ZIP，返回文件名和五个图片或色板字段 |
| `project:export-pokemon-artwork:v1` | `exportPokemonArtwork(id, artwork)` | 校验物种编号、五个字段及长度，使用原图标共享色板，独占创建 ZIP |

响应采用 `{ code, data?, message? }`。`OK` 返回数据，`CANCELED` 不改变当前工程。失败码包括 `INVALID_REQUEST`、`BUSY`、`BASE_UNAVAILABLE`、`NO_PROJECT`、`INVALID_EXTENSION`、`INVALID_PROJECT`、`INVALID_ARTWORK`、`EXISTS`、`PROJECT_CHANGED` 和 `IO_ERROR`。失败时保留当前工程。若磁盘文件被其他程序改动，可另存为新工程后核对两个版本。

图标交换使用单个 ZIP，主进程通过 `fflate` 在内存中读写根目录的 `icon.png` 和 `icon.pal`，通过 `fast-png` 编解码 24×24 索引图。导入保留像素索引并使用 PAL 中的 16 色，索引 0 透明。压缩包上限 256 KiB，两个条目各限 64 KiB，缺少或重复任一条目时拒绝替换。

宝可梦使用同一套 ZIP 大小限制、索引校验和重复项检查。根目录包含 `front.png`、`back.png`、`icon.png`、`normal.pal`、`shiny.pal`。帧数及色板分组规则见[使用指南](user-guide.md#替换和导出宝可梦图片)。替换和还原按一次操作记录，任一块不合法则整包不生效。

### 工程格式 v13

`.rbproj` 为 UTF-8 JSON，读写上限 4 MiB。顶层包含 `format`（`rb-studio`）、`version`（`13`）、`baseSha256`（原版 SHA-256 小写十六进制）、`changes`、`itemChanges`、`moveChanges`、`worldChanges`、`typeChanges`、`speciesChanges`、`wildChanges`、`trainerChanges` 和 `mapChanges`。九个数组都使用 `{ "id": 1, "field": "price", "value": 300 }` 这样的记录，模块内每个编号的同一字段只能出现一次。还原原值会删除差异。工程不包含整份 ROM、绝对路径和撤销历史。

- `changes` 沿用 v1 的种族值结构，编号为 1–1233，`hp`、`attack`、`defense`、`speed`、`spAttack`、`spDefense` 接受 1–255 的整数。
- `itemChanges` 的道具编号为 0–757。`price` 接受 0–65535 的整数，按 16 位小端写入。`flingPower` 接受 0–255 的整数，写入一个字节。
- v3 的 `itemChanges` 还接受字符串字段 `name` 和 `description`。名称最多 13 字节，描述最多 63 字节、3 行，换行编码为 `0xFE`，两种文本均另加 `0xFF` 终止符。工程只保存修改后的文本。

- v4 增加 `holdEffect` 和 `holdEffectParam`（`0x12`、`0x13` 各一字节）、`importance`（0–2）、`exitsBagOnUse`（0–1）、`pocket`（1–8）、`type`（0–26）和 `fieldUseFunc`（32 位小端，限 0 和底版道具已有函数）。`flingPower` 沿用 C# 编辑器的 `0x29`，保留 `0x28`。
- v4 的 `artwork` 使用 640 位小写十六进制字符串，依次存储 288 字节 4bpp 图块和 32 字节 BGR555 调色板。导出时为变化的块分别写入 GBA LZ77 字面量流，并更新对应图标表指针。未变的块继续使用原指针。
- v5 增加 `minYield` 和 `maxYield`，仅限道具槽位 514–581，取值为 0–255 的整数。打开和导出时按槽位合并底版值及两项差异，校验最小产量不超过最大产量。1.07 树果表起点为 `0x006843D4`，步长为 `0x1C`，最大产量位于 `+0x0A`，最小产量位于 `+0x0B`。背包分类筛选使用工程中的 `pocket` 值，修改分类不改变树果表映射。

- v6 增加 `moveChanges`，技能编号为 1–778，保留 0 号空槽。`moveName` 在 `0x003A4486 + id × 13` 处存储，最多 12 个编码字节，另加 `0xFF`。战斗表起点为 `0x003B0C5C`，步长为 `0x14`。`effect`、`power`、`target` 为 16 位小端，`priority` 为有符号字节，`flags` 为 32 位无符号小端。`moveType`、`accuracy`、`pp`、`secondaryEffectChance`、`split`、`argument`、`zMovePower` 和 `zMoveEffect` 各占一字节。只写入修改字段，保留 `+0x0B` 填充字节。

- v7 的 `worldChanges` 包含商店、定点、游走和交换差异。`stock` 的编号为 1–26，值为最多 25 个道具编号（1–757）的有序数组。导出仅为变更店铺分配新列表，使用共用 `FreeSpace` 写入 16 位小端编号和零终止符，再更新指针。
- `fixedSpecies` 编号 1–41，`wanted` 和 `offered` 编号 1–5。`roamingSpecies` 编号 1–7 对应游戏槽位 0–6，其中 0 和 2 只接受 2–510 的偶数，除以二后写入一个字节。其余物种取值 1–1233，按 16 位小端写入。全局 `roamingRate` 编号为 8，仅接受 `0xF0`、`0x70`、`0x30`、`0x10` 或 `0x00`。
- 随机替换排除旧工具禁用的形态和升级技能不足两条的物种。整批变更共用一次撤销记录，工程持久化抽取结果，重做和重新打开时不会重新抽取。

- v8 的 `typeChanges` 仅接受 `multiplier` 字段，值为数字 `0`、`0.5`、`1` 或 `2`。攻防属性编号均从 0 开始，保留编号 9 的「无」属性。格子编号 `id = 攻击属性编号 × 19 + 防守属性编号 + 1`，范围 1–361。导出在 `0x003ADEE2 + (id - 1) × 2` 处将倍率乘以 4096 后按 16 位小端写入。

- v9 的 `speciesChanges` 记录物种和图鉴差异。物种编号为 1–1233。`speciesName` 从 `0x003A0F80 + id × 11` 读取，最多 10 字节，另加终止符。`type1`、`type2` 为单字节，`ability1`、`ability2`、`abilityHidden`、`itemCommon`、`itemRare` 为 16 位小端。
- `category`、`height`、`weight` 使用全国图鉴编号 1–905。物种通过 `0x003B55A6` 映射到图鉴，记录从 `0x00653B3C + id × 36` 开始。分类最多 13 个编码字节，身高、体重分别以分米和百克保存。共用记录的形态共享差异。
- `levelMoves` 按技能编号、等级交替排列，最多 99 组。原始占位记录 `[0, 1]` 显示为空表。`teachMoves` 为技能编号列表。指针表分别从 `0x003EC740` 和 `0x003EDA88` 开始。只为修改过的列表重新分配空间，分别追加 `FFFF 0000` 和 `FFFF` 终止字。`evolutions` 按方式、参数、目标物种记录 10 组三元组，从 `0x003D45EC` 起每槽占 8 字节，保留末尾两字节。

- v10 在 `speciesChanges` 新增 `frontSprite`、`backSprite`、`partyIcon`、`normalPalette`、`shinyPalette`，值为原始 4bpp 图块或 BGR555 字节的小写十六进制字符串。按物种校验原始块长度，未变化的块保留原指针。正面、背面、普通色板、闪光色板的指针表分别位于 `0x00377740`、`0x00360D28`、`0x00364FF8`、`0x003692C8`，每项 8 字节。变更块通过全局分配器写入 GBA LZ77 字面量流，只替换指针，保留表项元数据。1.07 底版头部 `0x134` 指向闪光表，旧脚本的 `0x0036DCFC` 不适用于该表。
- 队伍图标指针表位于 `0x00669F30`，每项 4 字节，指向 1024 字节未压缩双帧图块。`0x0066C098 + id` 选择 `0x0066C8F4` 的六个共享色板之一，色板及其索引只读。

- v11 的 `speciesChanges` 按物种编号记录 `nationalId`（1–905）、`hoennId`（0–211）和 `mega`（0 或 1）。前两者按 16 位小端写入 `0x003B55A6` 和 `0x003B4C04` 起始的映射表，索引为物种编号减一。`mega` 仅更新物种记录 `+0x20` 的 `0x04` 位，其余位和进化条件保持原值。
- 1.07 底版中前 905 个物种与全国图鉴编号一一对应，资源检查验证此约束。会话按工程当前映射查找该图鉴的底版资料及差异。修改映射时，分类、身高和体重的差异仍归属原图鉴编号。原图鉴已无关联物种时保留差异，检查器支持单独还原。

- v12 的 `wildChanges` 按 `状态 × 65536 + 地图组 × 256 + 组内编号` 定位。仅 `24-106` 支持状态 1–8，其他地图使用状态 0。`field` 取 `land`、`water`、`rock` 或 `fish`。`value` 为空数组表示删除，否则为遭遇率和固定数量的 `[最低等级, 最高等级, 物种]` 三元组依次展开。物种 0 仅允许保留或还原底版的同一空槽。
- 1.07 的野生遭遇头表起点为 `0x0062863C`，每条 20 字节。导出时通过 `FreeSpace` 分配有变化的槽位和类型记录，保留其他类型指针，重建带终止标记的头表并统一更新 14 处引用。部分清空变化洞窟时保留九个连续头，整图清空后移除整组。写入后解析副本，核对所有类型和值。

- v13 的 `trainerChanges` 以训练家编号 1–863 为键，`trainer` 保存有变化的资料和队伍。名称最多 11 个编码字节；队伍 1–6 名，等级 1–100，四个技能、六项个体值。成员 `source` 是原始槽号，新增为 -1；移动成员保留未编辑字节，修改队伍时写副本并更新指针。
- `mapChanges` 以地图编号为键。`weather`、`region` 属于单张地图，`regionName` 以底版同区域的首张地图定位。`cells` 以共用图块表的首张地图定位，值为按位置升序的 `[格子序号, 16 位值, ...]`，位 0–9 为图块、10–11 为碰撞、12–15 为高度。`connections` 最多六条，保留方向、带符号偏移和目标地图编号。
- `object`、`warp`、`coord`、`bg` 按发生变化的事件表保存。按 `source` 继承原记录的保留字段，新增为 -1。保存和导出检查传送目标。写出独立事件表和表头，避免修改共享数据。直接 `0x5C` 战斗对象改绑训练家时复制战斗指令并跳回原脚本后续部分。
- 事件模板保存参数，不保存预分配地址。多技能教学师首次使用时校验两个菜单引用，复制原菜单表并追加新项。训练家队伍、事件、连接、区域名、脚本、对话及菜单共享 `FreeSpace`；容量不足或引用异常时取消导出，保留会话供用户撤销或另存。

主进程首次加载底版时验证指纹、物种名称与图鉴映射、学习技能指针、技能表与道具表范围、属性克制倍率、描述指针、文本终止符、商店指针及遭遇字段。打开时拒绝不兼容数据结构，将 v1–v12 工程归一化为 v13，首次保存时升级格式。后续扩展格式时保留旧版读取器并明确迁移步骤。现有工程保存时先在同目录写临时文件并回读，再校验磁盘快照并替换。新建、另存和导出采用独占创建，避免覆盖其他文件。

道具摘要按 ROM 表槽位关联名称、描述、图像和调色板。`name` 位于记录开头的 14 字节内。`description` 由记录偏移 `0x14` 处的小端 GBA 指针定位。原文可能由多条记录共享，导出时通过 `core/rom/free-space.ts` 为每条描述差异独立分配空间并更新对应指针。Run&Bun 1.07 的描述、图块和调色板共用 `[0x018A0000, 0x018F0000)`，按 4 字节对齐，写入前检查边界和 `0xFF` 填充。`icon` 为解压和解码后的 24×24 RGBA 像素，指针或压缩数据无效时返回 `null`，页面提示图标不可用。

资源列表的译名按类别放在 `desktop/src/assets/translations/zh-CN/`，随前端构建打包。`items.json` 和 `moves.json` 以完整英文原名为键、中文显示名为值。技能 `1000 Arrows` 使用编号到译名的嵌套对象区分 614 和 615。列表按原名精确匹配，缺少译名时回退到原名。译名只用于展示和搜索，记录仍通过槽位编号定位。`move-effects.json` 按效果编号提供中文说明。

错误在发生处保留原因，在服务边界转换为稳定错误码，在界面给出可执行的恢复建议。日志记录操作、阶段和错误码，排除 ROM 内容、个人路径和凭据。不要跨进程传递底层异常堆栈或任意命令执行入口。

`SessionData.maps` 来自底版地图组表。会话按 `mapGroup * 256 + mapNum` 建立唯一索引，按区域编号分组。跨模块引用具体地图时使用组号与组内编号，不能用区域名或译名定位。`maps.json` 的 `regions` 按 ROM 区域原名翻译，`locations` 按 `组号-组内编号` 补充楼层和房间名称。地图索引和译名不写入 `.rbproj` 或导出的 ROM。

底版解析按图块集结构偏移复用资源。`MapEntry` 的 `cells`、`primary`、`secondary` 只携带地图格子及共享的已解析资源，不向渲染层传递底版缓冲区。`core/map` 按需将 16 × 16 组合图块合成 RGBA 像素，`core/tileset` 读取原始或 LZ77 压缩的 4bpp 图块和 BGR555 调色板。主副图块以 512 为界，色板 0–5 取自主集，6–12 取自副集。上层的颜色索引 0 透明。对静态资源范围外的引用保留可用图层并报告编号，表指针及解压失败需明确报错。

## 5. ROM 功能接入条件

资源由 Studio 独立维护。`resources/rom/base.gba` 由本地提供。物种、技能和道具原文均从 ROM 解码，渲染层的中文翻译只用于显示和检索。物种译名先匹配原文，同名形态再按编号查找，未命中时回退原文。开发、构建和运行均不读取同级项目。`npm run verify:resources` 与桌面端共用 `loadBase()`，检查底版指纹和数据表。`npm run pack` 和 `npm run dist` 在打包前自动执行检查，缺少文件或校验失败时停止。新增资源时同步更新打包清单，避免把其他本地文件打入应用。

1. 导入先构建候选项目，校验版本、长度、指针范围、对齐和终止符。全部通过后替换当前项目。失败或取消时保留旧项目及未保存修改。
2. 写入前统一计算变更范围，通过项目级分配器检查容量、保留区和重叠。新增数据与指针更新属于同一次操作，失败时回滚全部变更。
3. 修改成功后统一更新撤销记录和脏标记。批量修改先展示影响范围并确认。撤销后校验字节和分配记录均恢复。
4. 导出时复制内存中的只读底版并应用当前净差异，写入新文件后回读校验。只有保存工程成功时才更新保存快照。磁盘错误或取消时保留内存修改和原始文件。
5. 自动化测试使用合成字节样本，覆盖正常读写、边界值、截断、空间不足、失败回滚和导出后重读。本地桌面构建内置原版。真实 ROM 不放入仓库、日志或公开附件，外部分发前核实授权。

## 6. 验证和评审

在 `rb-studio/` 下执行 `npm run check`。全新检出时先按 `.nvmrc` 选择 Node.js，使用 `npm ci` 按锁文件安装依赖。

| 环节 | 已自动检查 | 仍需人工确认 |
| --- | --- | --- |
| `check:structure` | 包模块类型、源码后缀、视图目录与入口、模块样式入口、私有组件文件名、通用组件入口、图标格式及重名 | 组件是否适合共享，样式是否正确引入和隔离 |
| `lint` | TypeScript 和 Vue 规则、常见静态导入边界、视图和组件直接访问桌面桥接 | 动态导入、间接依赖、循环依赖、跨层数据所有权 |
| `build` | Node 侧严格类型检查与编译、Vue 模板类型检查、Vite 生产构建与资源解析 | 是否加入无关资源、重复依赖或敏感数据 |
| `npm test` | 差异、撤销与重做、字段范围、底版不匹配、文件冲突、另存和导出逐字节比对 | 新模块的字段映射与真实底版兼容性 |
| `smoke -- --dist` | 页面标题、菜单和模块数量、工作区渲染、模块切换、`Ctrl+K` 搜索聚焦、布局恢复、主题切换与重载、正文字号、弹窗背景、Electron 桥接和控制台错误 | 原生窗口按钮、其余键盘操作、小窗口布局、错误和取消路径 |

冒烟检查使用合成数据和临时目录，覆盖新建、修改、保存、重开、导出、退出保护和撤销。`npm test` 已纳入 `check`。接入 CI 时在有桌面环境的 Windows 执行器上使用同一检查入口，记录失败步骤和脱敏后的诊断信息。

## 7. 协作和发布

- 使用 Git 协作时，分支聚焦一个可独立验收的变更。提交说明建议采用 `fix(studio): 恢复搜索框焦点` 这样的格式。避免混入无关格式化和生成物。
- 评审说明应包含改动原因、影响模块、测试结果和未覆盖场景。若涉及 IPC、数据格式、文件写入或打包，补充兼容性和回滚步骤。规则例外需说明影响、补偿验证和撤销条件。
- 新增依赖时说明用途、运行位置、许可和打包影响，随清单更新 `package-lock.json`。环境变量说明用途和默认值，示例文件只放占位值。
- 主进程、窗口或打包配置发生变化时执行 `npm run pack`，验证 `output/release/win-unpacked` 可启动。发布安装包时执行 `npm run dist`，分别验证安装版、便携版和卸载流程。
- 发布前核对清单版本、关于窗口与产物版本，记录发行说明、构建环境和产物校验值。保留上一可用版本。涉及项目数据迁移时，单独验证备份恢复，不能仅依赖降级应用。
