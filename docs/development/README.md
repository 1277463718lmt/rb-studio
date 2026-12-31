# 开发、验证与发布

[文档中心](../README.md) · [项目结构](project-structure.md) · [工程规范](standards.md)

## 环境要求

- Node.js `>= 20.19`
- npm `>= 10`

项目提供了 `.nvmrc`。使用 nvm 时可先切换版本：

```powershell
nvm use 20.19.3
```

## 本地启动

在仓库根目录执行 `npm ci`。Git 检出代码时会一并提供 Run&Bun 1.07 只读底版 `resources/rom/base.gba`。首次启动前执行资源校验，确认底版与当前版本的配置匹配。导出的 ROM 和 `.rbproj` 工程文件保留在本地。

```powershell
npm run verify:resources
npm run dev
```

`npm run verify:resources` 只读校验底版 SHA-256、物种与图鉴、技能表、属性克制表、道具表、商店和定点、游走及交换数据，并检查宝可梦图片与色板的完整性、统计道具图标、逐张渲染地图并报告缺失的静态图块。缺少资源时，按提示恢复对应文件后重新校验。仅运行 `npm run check` 时使用合成数据，无需准备底版。

`npm run dev` 同时启动 Vite 和 Electron。浏览器预览仅支持外壳，运行 `npm run vite` 即可。

```powershell
npm run vite
```

### 本地模拟更新

在仓库根目录运行 `npm run dev:update`。开发脚本在 `127.0.0.1:5174` 启动 Vite，打开独立的 Electron 窗口。窗口加载约 4 秒后会显示「软件更新 · 本地模拟」，也可选择「帮助 → 检查更新」。

1. 点击「立即下载」，约 10 秒内可以取消、重试或选择「后台下载」。点击底部状态栏的更新提示可返回弹窗。
2. 点击「模拟重启并安装」，看到「已模拟更新至」后可点击「再次模拟」。版本取当前软件的下一修订号（例如 `1.0.0 → 1.0.1`），进度由本地脚本生成，模拟完成后窗口保持打开。
3. 需要验证保存保护时，先新建一个测试工程并修改字段。**「保存工程并模拟重启」会实际写入当前工程文件**，保存失败时弹窗会显示原因。

「跳过此版本」只影响当前模拟会话。可从帮助菜单重新检查，关闭窗口后重新运行命令可再次验证启动提示。模拟使用独立的内存会话和最近工程列表，下载和安装均由脚本模拟。

## 检查与构建

```powershell
npm run check
```

`npm run check` 依次执行目录检查、ESLint、构建、开发日志与发布记录校验、单元测试和桌面冒烟测试。构建已包含类型检查，任一步失败都会停止。各环节也可单独运行。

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

## 自动检查与人工评审

| 环节 | 已自动检查 | 仍需人工确认 |
| --- | --- | --- |
| `check:structure` | 包模块类型、源码后缀、视图目录与入口、模块样式入口、私有组件文件名、通用组件入口、图标格式及重名 | 组件是否适合共享，样式是否正确引入和隔离 |
| `lint` | TypeScript 和 Vue 规则、常见静态导入边界、视图和组件直接访问桌面桥接 | 动态导入、间接依赖、循环依赖、跨层数据所有权 |
| `build` | Node 侧严格类型检查与编译、Vue 模板类型检查、Vite 生产构建与资源解析 | 是否加入无关资源、重复依赖或敏感数据 |
| `npm test` | 差异、撤销与重做、字段范围、底版不匹配、文件冲突、另存和导出逐字节比对 | 新模块的字段映射与真实底版兼容性 |
| `smoke -- --dist` | 页面标题、菜单和模块数量、工作区渲染、模块切换、`Ctrl+F` 搜索聚焦、布局恢复、主题切换与重载、正文字号、弹窗背景、Electron 桥接和控制台错误 | 原生窗口按钮、其余键盘操作、小窗口布局、错误和取消路径 |

冒烟检查使用合成数据和临时目录，覆盖新建、修改、保存、重开、导出和撤销，以及取消切换、退出保存冲突和窗口关闭时保存。`npm test` 已纳入 `check`。接入 CI 时在有桌面环境的 Windows 执行器上使用同一检查入口，记录失败步骤和脱敏后的诊断信息。

## 更新文档截图

在具备桌面环境的 Windows 上完成[底版校验](#本地启动)，然后执行：

```powershell
npm run docs:capture
```

命令构建应用，在独立的 Electron 会话中创建临时 `Example.rbproj`，按 `scripts/capture-docs.ts` 中的步骤切换主题和编辑器。全窗口按 1440 × 900、100% 缩放截图，弹窗和部分详情页只截取相关区域。结束后清理临时工程，不打开用户工程，不导出 ROM。

脚本切换界面后会等待绘制，捕获到与已有截图完全相同的图片时自动重试。所有截图通过检查后，才覆盖 `docs/assets/screenshots/` 中预设的同名 PNG，并将应用标志同步到 `docs/assets/images/logo.svg`。提交前预览截图，核对页签、快捷键、隐私和资源授权。此命令不属于 `npm run check`，常规检查不需要底版。

## 打包

生成免安装目录：

```powershell
npm run pack
```

生成 Windows 安装包和便携版：

```powershell
npm run dist
```

`prepack`、`predist` 在打包前检查资源。产物位于 `output/release/`，内置底版和译名。含完整 ROM 的构建供本机使用，向外分发前请确认资源授权。

### 更新日志维护

1. 平时按[记录模板](../changelogs/template.md)把改动写进[未发布的更改](../changelogs/unreleased.md)。先按模块分组，再写新增、优化、修复等具体条目，有 PR 时附上链接。
2. 准备发布时将本轮条目移入 `docs/changelogs/X.Y.x/X.Y.Z.md`，按[首个正式版](../changelogs/1.0.x/1.0.0.md)调整相对链接。首行使用 `# RB Studio X.Y.Z · 发布类型`，例如「✨ 功能更新」「🐛 问题修复」「🔥 紧急修复」。在 `unreleased.md` 中保留标题、导航和未归档条目。候选版收尾直接更新本版明细。
3. 在 [RELEASES.md](../../RELEASES.md) 顶部新增 `## X.Y.Z · 正式版`，与 `package.json` 同步。只在首条记录允许省略日期。确定发布日后追加 ` · YYYY-MM-DD`。按下表顺序编写，每项使用一行 `- 纯文本`。
4. 运行 `npm run changelog:generate` 更新 [CHANGELOG.md](../../CHANGELOG.md)，再运行 `npm run check`。索引按版本系列倒序分组。首版之前的[开发期记录](pre-1.0.md)独立存档。

| 标记与三级标题 | 维护要求 |
| --- | --- |
| `<!-- 工程格式 vN -->` | 每条记录的版本标题下方单独填写，N 为该版保存格式。此标记用于构建校验 |
| `### 版本亮点` | 每版 1–5 条，优先说明影响编辑或导出结果的变化。补丁版可只写一条修复 |
| `### 工程兼容性` | 仅在需要用户处理工程升级时添加。与上次发布的工程格式不同时必填，说明受影响的用户、读取范围、保存升级、备份与复核步骤 |
| `### 编辑功能`、`### 工程管理`、`### 工作区体验`、`### 新增功能`、`### 操作变化`、`### 功能优化`、`### 问题修复` | 按需添加，每组最多出现一次，写明旧入口或快捷键的新位置 |

Vite 启动和构建时提取摘要，检查版本顺序、日期、分组及最新格式是否与 `core/project/document.ts` 的 `formatVersion` 一致。开发时修改记录后重启预览。历史兼容性只取各自记录。内置日志完全离线，GitHub 发布页和标签下的完整记录由系统浏览器打开。

| 命令 | 结果 |
| --- | --- |
| `npm run changelog:generate` | 核对发布记录与版本文件，生成根目录索引 |
| `npm run changelog:check` | 检查索引、版本路径、标题及明细是否齐全，发现遗漏时退出并提示修复 |
| `npm run release:check` | 校验用户发布记录、版本顺序、日期、当前软件版本和工程格式 |
| `npm run release:notes` | 预览最新版本，待发布时输出 `output/notes/unreleased.md`，日期确定后按版本号输出 |
| `npm run release:notes -- 1.0.0` | 选择指定版本。填写发布日期后生成 `output/notes/1.0.0.md`，日期留空时仍输出 `output/notes/unreleased.md` |
| `npm run dev`、`npm run vite` | 「关于 → 技术信息」显示开发构建 |
| `npm run build`、`npm run pack`、`npm run dist` | 「关于 → 技术信息」显示「本地构建 · 未发布」 |
| `npm run dist:release` | 校验资源和发布条件，生成 Windows 安装版。「关于 → 技术信息」显示发布构建 |

软件更新窗口读取 `electron-updater` 返回的远端说明，按标题、列表和段落显示 Markdown、HTML 或纯文本中的文字。发布正文从上述命令生成，客户端升级前也能获取新版本的说明。

### 发布更新

源码、版本标签和安装版统一使用公开仓库 [1277463718lmt/rb-studio](https://github.com/1277463718lmt/rb-studio)。`npm run dist` 仅构建，不上传。安装版从该仓库的 GitHub Releases 获取更新；便携版仅供本地测试。

1. 在 `release/x.y.z` 核定交付范围、兼容性和日期，更新软件版本及锁文件。按[更新日志维护](#更新日志维护)整理开发明细、发布记录及索引。历史日期依据 GitHub Releases 的 `published_at`（UTC）。
2. 用 Node.js 20.19.3 在干净目录运行 `npm ci`、`npm run release:notes -- x.y.z`、`npm run check`、`npm run pack`、`npm run dist`。人工复核正文、快捷键和旧工程升级提示，试运行本地包。按[分支与版本策略](#分支与版本策略)合并，源码树变化时重新验证。
3. 在已验证的合并提交上按授权创建带注释标签。在该标签的干净检出中运行 `npm ci`、`npm run check`、`npm run dist:release` 和 `npm run release:notes -- x.y.z`。发布构建要求首条记录日期有效、版本与 `package.json` 一致、工作区干净且 HEAD 指向对应注释标签的提交。核对运行中的构建标记、安装包和 `latest.yml`，重新计算安装包 SHA-512 并比对清单。
4. 在 [RB Studio Releases](https://github.com/1277463718lmt/rb-studio/releases) 选择已验证的标签，用 `output/notes/x.y.z.md` 填写正文，只上传同一次发布构建的 `RB-Studio-Setup-<版本>.exe`、`RB-Studio-Setup-<版本>.exe.blockmap` 和 `latest.yml`。核对 `win-unpacked/resources/app-update.yml` 的 `owner` 和 `repo` 分别为 `1277463718lmt`、`rb-studio`。
5. 发布前确认内置 ROM 和其他资源的公开分发授权。GitHub 会自动提供标签对应的源码压缩包，其中也包含 Git 跟踪的 `resources/rom/base.gba`。不要另行上传 ROM、`win-unpacked`、`.rbproj` 或日志。保留旧版及对应 `.blockmap` 供差分更新。发布后核对实际发布日期，如跨日则在后续开发记录中校正归档日期。

**正式版使用 Latest 更新通道。** 例如 1.0.0 使用本仓库标签 `v1.0.0`，标题为「RB Studio 1.0.0 · 正式版」。先保存为草稿并核对附件，发布时不勾选 Pre-release，设为 Latest。发布后用未登录的浏览器确认最新发布页及清单可下载，在旧安装版上手动检查更新，在便携版上检查发布页跳转。发现问题时发布更高的修订版，不覆盖同版本附件。首次稳定发布后不要再在此通道推送内测版本。

Windows 安装版使用 `electron-updater` 检查版本、校验 SHA-512、下载并执行用户确认的 NSIS 更新；NSIS 配置允许生成和下载差分安装包。更新清单只接受严格版本号、唯一的 `RB-Studio-Setup-<版本>.exe` 及 SHA-512 校验值。本地便携版仅打开安装版发布页，不自动安装。当前未配置 Windows 代码签名，下载文件和 `latest.yml` 必须配套发布；不要在未签名状态下将校验值不匹配的文件标记为最新 Release。

启动时在后台检查更新，用户可通过「帮助 → 检查更新」手动检查。下载可取消，安装需用户确认。若有未保存修改，确认「保存工程并重启」会先将工程写入当前 `.rbproj`，保存冲突或失败时中止安装。安装程序只更新软件本身。客户端匿名访问公开 Release，不得内置 GitHub 令牌。

## 协作和发布

### 分支与版本策略

分支表示开发流程，软件版本表示交付状态。长期分支使用 `main` 和 `develop`，仅短期发布准备分支使用版本号命名。

| 分支 | 用途 | 合并方向 |
| --- | --- | --- |
| `main` | 稳定代码与对外发布。每个正式版本从此分支打版本标签 | 接收 `develop` 的发布合并和必要的发布修复 |
| `develop` | 汇总下一次发布的功能与修复，作为日常开发集成分支 | 接收功能分支和修复分支 |
| `feature/<名称>` | 开发一个可独立验收的功能 | 从 `develop` 创建，完成评审后合回 `develop` |
| `fix/<名称>` | 修复尚未发布版本中的问题 | 从 `develop` 创建，完成评审后合回 `develop` |
| `release/<主.次.修订>` | 冻结本次交付范围，整理版本和发布说明 | 从 `develop` 创建，验证后通过 PR 合回 `develop` |
| `hotfix/<名称>` | 修复已发布版本中的紧急问题 | 从 `main` 创建，合回 `main`，并同步合回 `develop` |

`package.json` 保存当前软件版本，在发布准备分支统一调整版本和锁文件。正式版本从 `1.0.0` 起算。发布后，兼容的新功能递增次版本，问题修复递增修订版本，出现不兼容变更时递增主版本。

在发布准备分支按[更新日志维护](#更新日志维护)归档摘要与详细记录。软件版本与 [.rbproj 格式版本](../reference/project-format.md#何时调整格式版本)独立。首版验收见 [1.0.0 发布验收清单](release-plan.md)。

- **稳定版**：通过 PR 将 `develop` 合入 `main`，在已验证的 `main` 发布提交上打标签（例如 `v1.0.0`），发布后将 `main` 同步回 `develop`。稳定版紧急修复使用 `hotfix/*`。
- GitHub Releases 选择已验证的版本标签。已发布的标签不移动、不复用。

### 变更评审

- 使用 Git 协作时，分支聚焦一个可独立验收的变更。提交说明建议采用 `fix(studio): 恢复搜索框焦点` 这样的格式。避免混入无关格式化和生成物。
- 评审说明应包含改动原因、影响模块、测试结果和未覆盖场景。若涉及 IPC、数据格式、文件写入或打包，补充兼容性和回滚步骤。规则例外需说明影响、补偿验证和撤销条件。
- 新增依赖时说明用途、运行位置、许可和打包影响，随清单更新 `package-lock.json`。环境变量说明用途和默认值，示例文件只放占位值。
- 主进程、窗口或打包配置发生变化时执行 `npm run pack`，验证 `output/release/win-unpacked` 可启动。用 `npm run dist` 验收本地安装版、便携版和卸载流程。公开附件由[发布构建](#发布更新)生成。
- 发布前核对清单版本、关于窗口与产物版本，记录发行说明、构建环境和产物校验值。保留上一可用版本。涉及项目数据迁移时，单独验证备份恢复，不能仅依赖降级应用。
