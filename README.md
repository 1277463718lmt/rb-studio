# RB Studio

Run&Bun 综合 ROM 编辑器的桌面端基础工程，基于 Electron、Vue 3、TypeScript 和 Vite。

宝可梦编辑器从 ROM 读取 1,233 个物种的名称、图片、属性、特性、携带道具、种族值、技能表、进化和图鉴资料。列表显示队伍图标，按英文原名匹配中文译名，同名形态再按编号区分。中文译名只用于显示和检索。列表可按属性筛选，第一或第二属性匹配即可，并可同时搜索名称或编号。

「宝可梦 → 基础资料」左上为基本信息，右上为图片预览，下方可编辑种族值、特性、携带道具和图鉴资料。Mega 形态开关位于基本信息中。分类、身高和体重随全国图鉴编号切换。工程格式 v13 兼容读取 v1–v12。

「宝可梦 → 基础资料 → 图片预览」可逐帧预览普通和闪光形态，通过一个 ZIP 替换或导出正面图、背面图、队伍图标及两套调色板。详见[图片规格与还原](docs/user-guide.md#替换和导出宝可梦图片)。

技能编辑器支持按编号、中文译名和英文原名搜索 778 条技能，可同时按属性和分类（物理、特殊、变化）筛选。可编辑名称及 13 项战斗字段。译名只用于显示和搜索。

左侧「商店」「定点」「游走」「交换」分别提供 26 家商店的商品管理、41 个定点槽位、7 个游走槽位及全局概率、5 组 NPC 交换。定点与交换支持确认后整批随机替换。

「克制」从底版读取 19 × 19 属性克制表。按攻击、防守属性搜索定位，可设置 0、0.5、1、2 倍并单格还原。

「训练家」从底版读取 863 位训练家，支持进度与区域筛选、队伍编辑、能力值计算，与地图上的直接战斗事件双向定位。

「地图」从底版读取 34 个地图组的 519 张地图，按 99 个区域分组。支持静态画面分层预览、缩放、网格、遭遇地形及图块和调色板检查。可编辑天气、区域、图块、碰撞、高度、四类事件和地图连接，并查看脚本或使用九种事件模板。操作见[地图编辑](docs/user-guide.md#地图编辑)。

「遭遇」与「地图 → 野生遭遇」共用一份工程差异。底版有 123 张地图配置了 227 张类型表。支持增删地图遭遇和类型、调整物种与等级、批量替换、随机化和撤销。「宝可梦 → 分布地点」可定位具体槽位。操作见[野生遭遇](docs/user-guide.md#野生遭遇)。

桌面端使用内置 Run&Bun 1.07 原版创建和打开 `.rbproj` 差异工程。当前可编辑宝可梦六项种族值、道具原文、价格、携带效果、背包与使用属性、投掷伤害和树果产量，支持保存工程或导出新的 `.gba`。道具列表支持按工程中的背包分类筛选，并可同时搜索名称或编号。道具图标与调色板通过一个 ZIP 压缩包整体替换和导出，包内包含 `icon.png` 和 `icon.pal`。

## 文档导航

| 文档 | 适合查阅的内容 |
| --- | --- |
| [使用指南](docs/user-guide.md) | Windows 启动方式、工作区操作和常见问题 |
| [更新日志](docs/change-log.md) | RB Studio 各版本的变化与限制 |
| [旧版功能迁移对照](docs/migration-reference.md) | `rb-editor-tool` 的编辑功能、保存流程和迁移验证建议 |
| [工程规范](docs/engineering-standards.md) | 代码分层、模块边界、验证和发布 |
| [项目开发约定](AGENTS.md) | 项目目录职责和开发约束 |

## 环境要求

- Node.js `>= 20.19`
- npm `>= 10`

项目提供了 `.nvmrc`。使用 nvm 时可先切换版本：

```powershell
nvm use 20.19.3
```

## 开发

```powershell
npm ci
npm run verify:resources
npm run dev
```

开发、测试和打包均可在独立的 `rb-studio/` 目录完成。宝可梦、技能和道具原名直接从底版读取，中文译名由 `desktop/src/assets/translations/zh-CN/` 维护。`*.gba` 和 `*.rbproj` 由 Git 忽略，从 Git 新检出源码时，请将自备的 Run&Bun 1.07 原版放到 `resources/rom/base.gba`。基础汉化和半汉化的指纹不同。

`npm run verify:resources` 只读校验底版 SHA-256、物种与图鉴、技能表、属性克制表、道具表、商店和定点、游走及交换数据，并检查宝可梦图片与色板的完整性、统计道具图标、逐张渲染地图并报告缺失的静态图块。缺少资源时，按提示恢复对应文件后重新校验。仅运行 `npm run check` 时使用合成数据，无需准备底版。

`npm run dev` 同时启动 Vite 和 Electron。浏览器预览仅支持外壳，运行 `npm run vite` 即可。

```powershell
npm run vite
```

## 检查与构建

```powershell
npm run check
```

`npm run check` 依次执行目录检查、ESLint、构建、单元测试和桌面冒烟测试。构建已包含类型检查，任一步失败都会停止。各环节也可单独运行。

| 单独运行 | 检查范围 |
| --- | --- |
| `npm run check:structure` | 模块类型和文件后缀、视图和通用组件的目录、入口、样式及图标命名 |
| `npm run lint` | TypeScript、Vue、Electron、开发脚本和配置，警告也会导致失败 |
| `npm run typecheck` | 检查 Vue 模板、渲染层、主进程、预加载脚本、领域模型及开发脚本，不生成文件 |
| `npm run build:node` | 编译 Electron、共享领域、IPC 契约和开发脚本到 `output/node/` |
| `npm run build` | 执行 `build:node`，检查 Vue 类型并将渲染层构建到 `output/renderer/` |
| `npm test` | 合成数据验证工程会话、差异校验、文件保护和导出回读 |
| `npm run smoke -- --dist` | 用 Electron 验证工作区、主题、工程新建、编辑、保存、重开、导出和退出保护 |

单独运行 `npm run smoke` 时，默认读取 `output/renderer/`，可用 `RB_STUDIO_URL` 指向本地预览服务。完整检查始终使用本次构建。冒烟截图写入系统临时目录。

## 打包

生成免安装目录：

```powershell
npm run pack
```

生成 Windows 安装包和便携版：

```powershell
npm run dist
```

`prepack`、`predist` 在打包前检查资源。产物位于 `output/release/`，内置底版和译名，运行时不需要旧工具。含完整 ROM 的构建供本机使用，向外分发前请确认资源授权。

## 目录结构

下图列出源码目录和主要入口。预留目录用 `.gitkeep` 保留，加入首个实际文件后即可移除占位文件。

```text
rb-studio/
├── desktop/                         Vue 渲染层源码
│   ├── index.html
│   ├── tsconfig.json                渲染层和 Vue 模板检查
│   └── src/
│       ├── App.vue                  顶层视图装配
│       ├── main.ts                  Vue 应用入口
│       ├── assets/
│       │   ├── icons/               界面图标
│       │   ├── level-up-moves.json  手动批量补全用的升级技能数据
│       │   └── translations/zh-CN/  资源列表的简体中文名称，按类别分文件
│       │       ├── pokemon.json     宝可梦英文原名到中文名的映射，同名形态按编号区分
│       │       ├── abilities.json   特性编号对应的中文名称
│       │       ├── items.json       道具英文原名到中文名的映射
│       │       ├── maps.json        区域英文原名对应的译名和按地图编号补充的地点名
│       │       ├── moves.json       技能英文原名到中文名的映射
│       │       └── move-effects.json 技能效果编号对应的中文说明
│       ├── components/              跨模块通用组件
│       │   ├── index.ts
│       │   ├── app-icon/
│       │   ├── move-split-icon/     技能分类筛选与详情共用的图标
│       │   ├── pixel-image/         列表与详情共用的像素图组件
│       │   ├── resource-filters/    列表和选择弹窗共用的背包分类、属性与技能分类筛选
│       │   └── type-icon/           宝可梦、技能和属性克制表共用的属性图标
│       ├── composables/             公共 Vue 组合式函数
│       │   ├── use-resource-filters.ts  搜索、组合筛选和候选数量统计
│       │   └── use-theme.ts         主题切换与偏好恢复
│       ├── constants/               公共常量和枚举
│       │   └── type-icons.ts        属性名与本地 SVG 图标的对应关系
│       ├── core/                    ROM 领域逻辑，主进程与页面共享纯 TypeScript 模块
│       │   ├── rom/                 字节读写、指针、空间分配和共用图片编解码
│       │   ├── project/             项目会话、修改记录和撤销
│       │   ├── profiles/            ROM 版本、地址和结构配置
│       │   ├── map/                 地图头、布局绘制、区域索引、连接和地图画面合成
│       │   ├── event/               对象形象、NPC、传送、坐标和背景事件
│       │   ├── tileset/             主副图块集、组合图块及调色板解析
│       │   ├── wild/                野生遭遇表解析、变更校验、批量替换与导出回读
│       │   ├── world/               训练家与队伍、商店、定点、游走和 NPC 交换的读写与校验
│       │   ├── pokemon/             物种、图片与色板、图鉴、技能学习、进化和属性克制表
│       │   ├── move/                技能名称和战斗字段的读取、校验及写入
│       │   ├── item/                道具名称、描述、图标解析和字段映射
│       │   ├── script/              脚本解析、文本预览和事件模板编译
│       │   └── text/                GBA 文本编解码
│       ├── services/                渲染进程应用服务
│       │   └── desktop.ts
│       ├── stores/                  跨视图共享状态（预留）
│       ├── style/                   全局样式和设计变量
│       │   ├── _tokens.scss         字号、间距、圆角和控件尺寸
│       │   ├── _themes.scss         深浅主题的语义配色和交互状态
│       │   ├── _element-plus.scss   Element Plus 主题适配
│       │   ├── _controls.scss       输入框、下拉列表、复合控件和操作按钮
│       │   └── index.scss
│       ├── types/                   渲染层类型和全局声明
│       │   ├── index.ts             编辑器模块、资源和菜单类型
│       │   └── global.d.ts          桌面桥接和全局组件声明
│       ├── utils/                   纯函数，如同名技能的译名匹配
│       └── views/
│           ├── studio/              桌面编辑器外壳
│           │   ├── index.vue
│           │   ├── components/
│           │   ├── composables/     工程命令、会话、工作区标签和未保存保护
│           │   └── style/
│           │       └── index.scss
│           └── workspace/           编辑工作区
│               ├── index.vue
│               ├── components/
│               ├── composables/     工作区选项、译名与搜索
│               └── style/
│                   └── index.scss
├── docs/
│   ├── change-log.md
│   ├── engineering-standards.md
│   ├── migration-reference.md
│   └── user-guide.md
├── electron/
│   ├── ipc/                         通道注册、校验和处理器
│   │   ├── project.ts               工程命令和关闭保护
│   │   └── window-theme.ts          原生窗口配色同步
│   ├── services/                    文件读写和系统服务
│   │   └── project-files.ts         底版校验、工程读写和导出
│   ├── icon.ico
│   ├── main.ts
│   ├── paths.ts                     主进程和测试共用的运行时路径
│   ├── preload.cts                 编译为 CommonJS preload
│   └── window-options.ts
├── output/                          自动生成的构建产物，Git 忽略
│   ├── node/                        Electron、共享模块和开发脚本
│   ├── renderer/                    Vite 构建的页面和静态资源
│   └── release/                     解包应用、安装包和便携版
├── resources/                       项目独立维护的内置资源
│   └── rom/
│       └── base.gba                 本地只读底版，随应用打包
├── shared/
│   └── ipc/desktop.ts               跨进程命令、返回值和桥接接口
├── scripts/                         启动、资源校验和自动化测试
│   ├── check-structure.cjs
│   ├── item-fixture.ts
│   ├── map-fixture.ts
│   ├── pokemon-fixture.ts
│   ├── world-fixture.ts
│   ├── launch-electron.ts
│   ├── project.test.ts
│   ├── smoke.ts
│   └── verify-resources.ts
├── .editorconfig
├── .gitignore
├── .nvmrc
├── AGENTS.md
├── README.md
├── eslint.config.mjs
├── package.json
├── package-lock.json
├── tsconfig.json                    共享严格检查选项
├── tsconfig.node.json               Node 与 Electron 编译配置
└── vite.config.ts
```

### 开发脚本

`scripts/` 用于开发和验证，不包含在最终安装包中。

- `check-structure.cjs` 检查模块类型、文件后缀、组件和图标目录约定。
- 除 `check-structure.cjs` 外，开发脚本使用 TypeScript 并编译到 `output/node/scripts/`。
- `launch-electron.ts` 统一启动 Electron，并处理可能影响启动的环境变量。
- `verify-resources.ts` 复用桌面端加载逻辑，校验项目内的只读底版和业务数据表。
- `world-fixture.ts` 为商店、定点、游走和交换测试构造合成数据。
- `item-fixture.ts` 为道具解析测试和桌面测试构造共享描述、图标与调色板。
- `map-fixture.ts` 为地图解析和桌面测试构造训练家、战斗事件、地图组、布局、区域表、主副图块集、调色板和野生遭遇表。
- `pokemon-fixture.ts` 为物种编辑和桌面测试构造原文、共享图鉴与技能表。
- `project.test.ts` 使用 Node 内置测试运行器验证工程会话和文件操作。
- `smoke.ts` 加载构建后的页面，检查桌面壳是否正常渲染，并输出截图。

### 代码放置约定

- `package.json` 声明 `"type": "module"`。应用源码统一使用严格 TypeScript，Vue 单文件组件使用 `<script setup lang="ts">`。Electron 主进程编译为 ESM，`.cts` preload 编译为 CommonJS。详见[TypeScript 模块规范](docs/engineering-standards.md#typescript-模块边界)。
- 界面图标统一放在 `desktop/src/assets/icons/`，支持 SVG、PNG 和 WebP。组件通过 `AppIcon` 按文件名引用。
- 外壳和业务页面放在 `views/<模块名>/`。`index.vue` 是模块入口，`style/index.scss` 是样式入口。模块私有组件和组合式函数分别放在模块内的 `components/` 和 `composables/`，确认跨模块复用后再提取到 `desktop/src/` 下的对应目录。
- `desktop/src/services/desktop.ts` 封装桌面运行环境读取、窗口主题同步和工程命令。文件操作由 `electron/ipc/` 校验请求并调用 `electron/services/`。ROM 字节解析、校验和编辑规则归 `desktop/src/core/` 管理。
- 在「视图」菜单切换深色或浅色主题。新模块复用[排版与主题变量](docs/engineering-standards.md#排版与主题变量)，无需在页面中判断主题名称。
