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

在仓库根目录执行 `npm ci`。要用桌面端编辑数据，请先将自备的 Run&Bun 1.07 原版放在 `resources/rom/base.gba`。汉化版的指纹不同，不能替代。底版和 `.rbproj` 均不纳入 Git。

```powershell
npm run verify:resources
npm run dev
```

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

## 自动检查与人工评审

| 环节 | 已自动检查 | 仍需人工确认 |
| --- | --- | --- |
| `check:structure` | 包模块类型、源码后缀、视图目录与入口、模块样式入口、私有组件文件名、通用组件入口、图标格式及重名 | 组件是否适合共享，样式是否正确引入和隔离 |
| `lint` | TypeScript 和 Vue 规则、常见静态导入边界、视图和组件直接访问桌面桥接 | 动态导入、间接依赖、循环依赖、跨层数据所有权 |
| `build` | Node 侧严格类型检查与编译、Vue 模板类型检查、Vite 生产构建与资源解析 | 是否加入无关资源、重复依赖或敏感数据 |
| `npm test` | 差异、撤销与重做、字段范围、底版不匹配、文件冲突、另存和导出逐字节比对 | 新模块的字段映射与真实底版兼容性 |
| `smoke -- --dist` | 页面标题、菜单和模块数量、工作区渲染、模块切换、`Ctrl+K` 搜索聚焦、布局恢复、主题切换与重载、正文字号、弹窗背景、Electron 桥接和控制台错误 | 原生窗口按钮、其余键盘操作、小窗口布局、错误和取消路径 |

冒烟检查使用合成数据和临时目录，覆盖新建、修改、保存、重开、导出、退出保护和撤销。`npm test` 已纳入 `check`。接入 CI 时在有桌面环境的 Windows 执行器上使用同一检查入口，记录失败步骤和脱敏后的诊断信息。

## 更新文档截图

在具备桌面环境的 Windows 上准备好[本地底版](#本地启动)，然后执行：

```powershell
npm run docs:capture
```

命令构建应用，在独立的 Electron 会话中创建临时 `Example.rbproj`，按 `scripts/capture-docs.ts` 中的步骤切换主题和编辑器。全窗口按 1440 × 900、100% 缩放截图，弹窗和部分详情页只截取相关区域。结束后清理临时工程，不打开用户工程，不导出 ROM。

脚本会覆盖 `docs/assets/screenshots/` 中预设的同名 PNG，并将应用标志同步到 `docs/assets/images/logo.svg`。提交前预览截图，检查文字、隐私和资源授权。此命令不属于 `npm run check`，常规检查不需要底版。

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

## 协作和发布

- 使用 Git 协作时，分支聚焦一个可独立验收的变更。提交说明建议采用 `fix(studio): 恢复搜索框焦点` 这样的格式。避免混入无关格式化和生成物。
- 评审说明应包含改动原因、影响模块、测试结果和未覆盖场景。若涉及 IPC、数据格式、文件写入或打包，补充兼容性和回滚步骤。规则例外需说明影响、补偿验证和撤销条件。
- 新增依赖时说明用途、运行位置、许可和打包影响，随清单更新 `package-lock.json`。环境变量说明用途和默认值，示例文件只放占位值。
- 主进程、窗口或打包配置发生变化时执行 `npm run pack`，验证 `output/release/win-unpacked` 可启动。发布安装包时执行 `npm run dist`，分别验证安装版、便携版和卸载流程。
- 发布前核对清单版本、关于窗口与产物版本，记录发行说明、构建环境和产物校验值。保留上一可用版本。涉及项目数据迁移时，单独验证备份恢复，不能仅依赖降级应用。
