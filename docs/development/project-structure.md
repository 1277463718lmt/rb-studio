# 项目目录与模块边界

[文档中心](../README.md) · [开发与构建](README.md)

## 模块关系

```mermaid
flowchart TB
    subgraph Renderer[Vue 渲染进程]
        Shell[桌面外壳与工作区] --> Editors[业务编辑器]
        Shell --> Session[ProjectSession 工程会话]
        Editors -->|提交编辑意图| Shell
        Shell --> Service[桌面应用服务]
    end
    Service --> Bridge[Preload 具名方法]
    subgraph Main[Electron 主进程]
        IPC[IPC 请求校验] --> Files[工程文件服务]
        Files -->|只读| Base[底版 ROM]
        Files -->|读写| Document[工程文件]
        Files -->|新建或确认替换| Export[导出的 ROM]
    end
    Bridge -->|白名单通道| IPC
    Session -.-> Core[共享 TypeScript 领域模块]
    Files -.-> Core
```

虚线表示两端复用同一份领域代码，不表示共享内存。渲染进程管理可撤销的编辑状态；主进程保管底版、文件路径和磁盘快照。跨进程请求见 [IPC 契约](../reference/ipc.md)。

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
│       │   ├── context-popup/      资源树、地图事件和遭遇操作共用的浮动菜单
│       │   ├── move-split-icon/     技能分类筛选与详情共用的图标
│       │   ├── pixel-image/         列表与详情共用的像素图组件
│       │   ├── resource-filters/    列表和选择弹窗共用的背包分类、属性与技能分类筛选
│       │   ├── restore-button/      共用还原按钮（图标、文字和菜单项）
│       │   └── type-icon/           宝可梦、技能和属性克制表共用的属性图标
│       ├── composables/             公共 Vue 组合式函数
│       │   ├── use-map-history.ts   按地图或图块集管理本机收藏和最近使用
│       │   ├── use-resource-filters.ts  搜索、组合筛选和候选数量统计
│       │   └── use-theme.ts         主题切换与偏好恢复
│       ├── constants/               公共常量和枚举
│       │   ├── application.ts       应用信息、构建类型和内置发布记录
│       │   ├── editor-features.ts   编辑功能开关
│       │   └── type-icons.ts        属性名与本地 SVG 图标的对应关系
│       ├── core/                    ROM 领域逻辑，主进程与页面共享纯 TypeScript 模块
│       │   ├── rom/                 字节读写、指针、空间分配和共用图片编解码
│       │   ├── project/             项目会话、修改记录和撤销
│       │   ├── profiles/            ROM 版本、地址和结构配置
│       │   ├── map/                 地图头、画笔选区、布局绘制、区域索引、连接和地图画面合成
│       │   ├── event/               对象形象、NPC、传送、坐标和背景事件
│       │   ├── tileset/             主副图块集、组合图块及调色板解析
│       │   ├── wild/                野生遭遇表解析、变更校验、批量替换与导出回读
│       │   ├── world/               训练家与队伍、商店、定点、游走和 NPC 交换的读写与校验
│       │   ├── pokemon/             物种、图片与色板、图鉴、技能学习、进化和属性克制表
│       │   ├── move/                技能名称、战斗字段和战斗动画指针的读取、校验及写入
│       │   ├── item/                道具名称、描述、图标解析和字段映射
│       │   ├── script/              脚本解析、文本预览和事件模板编译
│       │   └── text/                GBA 文本编解码
│       ├── services/                渲染进程应用服务
│       │   ├── desktop.ts
│       │   └── updater.ts          更新状态桥接与版本号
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
│       ├── utils/                   纯函数，如同名技能译名匹配、修改摘要和远端发布说明格式化
│       └── views/
│           ├── studio/              桌面编辑器外壳
│           │   ├── index.vue
│           │   ├── components/      标题栏、活动栏、资源管理器、检查器、状态栏、修改总览、使用指南、更新日志、更新与关于弹窗
│           │   ├── composables/     工程命令、最近列表、空间估算、会话、工作区标签、未保存保护和更新状态
│           │   └── style/
│           │       └── index.scss
│           └── workspace/           编辑工作区
│               ├── index.vue
│               ├── components/
│               ├── composables/     工作区选项、地图与训练家检索、译名和野生遭遇剪贴板
│               └── style/           工作区入口及按模块拆分的局部样式（_sheet、_tabs、_pokemon 等）
│                   └── index.scss
├── docs/
│   ├── assets/                      文档图片，不参与应用打包
│   │   ├── images/                  标志、横幅等通用图片
│   │   ├── screenshots/             工作区及各编辑器的界面截图
│   │   └── diagrams/                架构图和流程图
│   ├── changelogs/                  开发记录与版本归档
│   │   ├── template.md              分模块记录模板
│   │   ├── unreleased.md            日常开发记录
│   │   └── 1.0.x/                   按版本系列归档，每个版本独立一份 Markdown
│   ├── guide/                       各编辑器操作说明
│   ├── development/                 开发、构建与工程规范
│   ├── reference/                   工程格式与桌面接口
│   ├── README.md                    文档导航
│   └── user-guide.md                启动、工程管理和工作区
├── electron/
│   ├── ipc/                         通道注册、校验和处理器
│   │   ├── project.ts               工程命令和关闭保护
│   │   ├── updater.ts               更新命令、保护与发布来源
│   │   └── window-theme.ts          原生窗口配色同步
│   ├── services/                    文件读写和系统服务
│   │   ├── project-files.ts         底版校验、工程读写、空间估算和导出
│   │   ├── updater.ts               更新状态机、取消、重试与安装约束
│   │   └── recent-projects.ts       最近打开工程持久化存储
│   ├── icon.ico
│   ├── main.ts
│   ├── paths.ts                     主进程和测试共用的运行时路径
│   ├── preload.cts                 编译为 CommonJS preload
│   └── window-options.ts
├── output/                          自动生成的构建产物，Git 忽略
│   ├── node/                        Electron、共享模块和开发脚本
│   ├── notes/                       生成的发布说明 Markdown
│   ├── renderer/                    Vite 构建的页面和静态资源
│   └── release/                     解包应用、安装包和便携版
├── resources/                       项目独立维护的内置资源
│   └── rom/
│       └── base.gba                 Git 跟踪的只读底版，随应用打包
├── shared/
│   ├── changelog.ts                  构建脚本与界面共用的版本摘要类型
│   └── ipc/                          跨进程命令、返回值和桥接接口
│       ├── desktop.ts                桌面桥接组合入口
│       └── updater.ts                更新命令、状态和错误类型
├── scripts/                         启动、资源校验和自动化测试
│   ├── capture-docs.ts              文档截图与标志同步
│   ├── changelog.ts                 生成与校验开发日志索引
│   ├── check-structure.cjs
│   ├── dev-update.ts                本地模拟更新窗口入口
│   ├── item-fixture.ts
│   ├── map-fixture.ts
│   ├── pokemon-fixture.ts
│   ├── world-fixture.ts
│   ├── launch-electron.ts
│   ├── project.test.ts
│   ├── release-notes.ts             生成 GitHub Releases 正文
│   ├── releases.ts                  解析用户发布记录并校验发布构建身份
│   ├── update-fixture.ts            更新测试用的合成发布清单
│   ├── smoke.ts
│   └── verify-resources.ts
├── .editorconfig
├── .gitignore
├── .nvmrc
├── AGENTS.md
├── CHANGELOG.md                     自动生成的开发日志索引
├── README.md
├── RELEASES.md                      用户版本发布记录
├── eslint.config.mjs
├── package.json
├── package-lock.json
├── tsconfig.json                    共享严格检查选项
├── tsconfig.node.json               Node 与 Electron 编译配置
└── vite.config.ts
```

## 开发脚本

`scripts/` 用于开发、验证与发布准备，不包含在最终安装包中。

- `changelog.ts` 核对版本目录并生成 [CHANGELOG.md](../../CHANGELOG.md)。`releases.ts` 从 [RELEASES.md](../../RELEASES.md) 提取用户摘要，供 Vite 注入和 `release-notes.ts` 生成[发布说明](README.md#更新日志维护)。

- `check-structure.cjs` 检查模块类型、文件后缀、组件和图标目录约定。
- 除 `check-structure.cjs` 外，开发脚本使用 TypeScript 并编译到 `output/node/scripts/`。
- `launch-electron.ts` 统一启动 Electron，并处理可能影响启动的环境变量。
- `dev-update.ts` 通过 `update-fixture.ts` 提供的模拟客户端验证更新交互，参见[本地模拟更新](README.md#本地模拟更新)。
- `capture-docs.ts` 用临时工程操作实际桌面界面，检查空白或重复帧后更新[文档截图](README.md#更新文档截图)，不随应用打包。
- `verify-resources.ts` 复用桌面端加载逻辑，校验项目内的只读底版和业务数据表。
- `world-fixture.ts` 为商店、定点、游走和交换测试构造合成数据。
- `item-fixture.ts` 为道具解析测试和桌面测试构造共享描述、图标与调色板。
- `map-fixture.ts` 为地图解析和桌面测试构造训练家、战斗事件、地图组、布局、区域表、主副图块集、调色板和野生遭遇表。
- `pokemon-fixture.ts` 为物种编辑和桌面测试构造原文、共享图鉴与技能表。
- `project.test.ts` 使用 Node 内置测试运行器验证工程会话和文件操作。
- `smoke.ts` 加载构建后的页面，检查桌面壳是否正常渲染，并输出截图。

## 新增模块时如何放文件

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

`studio` 和 `workspace` 使用相同的目录布局。下表路径相对于 `desktop/src/`。项目根目录下的 `shared/` 用于跨进程契约和构建时共享类型。

| 代码职责 | 放置位置 | 评审时确认 |
| --- | --- | --- |
| 模块装配、页面状态、事件协调 | `views/<模块名>/index.vue` | 其他模块仅引用此入口，禁止读取内部组件或样式 |
| 模块专属组件 | `views/<模块名>/components/*.vue` | 文件用 kebab-case，组件名用多词 PascalCase |
| 模块样式 | `views/<模块名>/style/index.scss` | 由入口引入，按根类或组件前缀隔离。弹窗传送至 body 时使用独立类名 |
| 仅供一个模块使用的组合式逻辑 | `views/<模块名>/composables/use-*.ts` | 导出 `useXxx`，释放监听、定时器和订阅 |
| 通用 UI | `components/<组件名>/index.vue` | 接口与具体业务无关，跨模块复用。需要全局注册时统一在 `components/index.ts` 处理 |
| 公共组合式逻辑 | `composables/use-*.ts` | 跨视图复用，不引用特定页面的私有实现 |
| 公共常量与枚举 | `constants/` | 只放跨模块共享的稳定值。ROM 版本和地址配置放入 `core/profiles/` |
| 共享类型 | `types/`、仓库根目录的 `shared/` | 集中描述跨模块 TypeScript 契约。局部类型随实现维护 |
| 通用工具 | `utils/` | 只依赖输入参数，领域计算放入对应的 `core/` 子目录 |
| 跨视图共享状态 | `stores/` | 明确状态的所有者、写入入口和清理时机，避免复制 ROM 字节 |
| 桌面能力和应用用例 | `services/*.ts` | 集中访问预加载桥接、协调领域操作和转换外部错误 |
| ROM 领域逻辑 | `core/<领域>/` | 主进程与页面共享纯 `.ts` 模块，输入和输出可脱离窗口构造和测试 |

预留目录使用 `.gitkeep` 保留，加入首个实际文件时移除占位文件。其余目录随首个使用场景创建。优先把代码留在所属模块，出现稳定的跨模块需求后，再提取共享组件、组合式函数或工具。通用组件和服务不能反向依赖 `views/`。禁止通过公共导出文件绕开模块边界。

活动栏切换模块，资源管理器展示和筛选当前模块的资源。外壳统一维护选中对象并同步给资源管理器、工作区和属性检查器。工作区通过 `views/workspace/components/workspace-tabs.vue` 展示当前资源名称，资源标识由模块和对象编号组成。`pokemon-stats.vue` 读取会话并向外壳提交字段编辑意图。
