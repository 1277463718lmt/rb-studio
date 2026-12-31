# Electron 与 IPC 契约

[文档中心](../README.md) · [工程文件格式](project-format.md)

## 进程边界

`shared/ipc/desktop.ts` 定义桥接方法、工程命令、响应和错误码。`desktop/src/services/desktop.ts` 读取预加载脚本公开的平台、Electron 和 Chromium 版本，供「关于 RB Studio」展示和复制。浏览器预览缺少桥接时显示预览状态。主进程保留文件和系统权限，渲染进程只消费具名能力。

窗口主题通过 `setWindowTheme(theme)` 发送单向通知 `window:theme:v1`。`electron/ipc/window-theme.ts` 仅接受当前窗口主框架发出的 `dark` 或 `light`，忽略无效请求。主进程从窗口配置取色，更新窗口背景和 Windows 标题栏按钮。浏览器预览只应用页面主题。

原生窗口关闭被 `beforeunload` 拦截后，主进程通过 `window:close-requested:v1` 通知 `onCloseRequested(listener)`。渲染进程与「文件 → 退出」共用关闭流程：等待正在进行的保存，或调用关闭工程命令。取消或保存失败时不重试关闭；成功后才再次关闭窗口。主进程不强制绕过卸载保护。

## 保存现有工程的时序

```mermaid
sequenceDiagram
    participant UI as 渲染进程
    participant Bridge as Preload
    participant Main as 主进程
    participant Disk as 文件系统
    UI->>Bridge: saveProject(document)
    Bridge->>Main: project:save:v1
    Main->>Main: 校验请求来源、活动工程和文档
    Main->>Disk: 在同目录写入临时文件并回读校验
    Main->>Disk: 读取原工程，核对磁盘快照
    alt 原文件未被外部修改
        Main->>Disk: 用临时文件替换原文件
        Main-->>Bridge: OK 和文件名
        Bridge-->>UI: 成功，更新已保存快照
    else 原文件已被外部修改
        Main->>Disk: 清理临时文件，不覆盖原文件
        Main-->>Bridge: PROJECT_CHANGED
        Bridge-->>UI: 保留内存修改，提示另存为
    end
```

图中展示请求校验通过后的保存与冲突分支。新建和另存为采用独占创建，不替换已有文件。

## 工程命令

工程 IPC 仅接受当前窗口主框架发出的请求。主进程通过原生对话框、受限最近工程存储、preload `webUtils.getPathForFile` 解析的拖入文件或主进程启动/单实例参数取得路径，渲染进程不能传入任意未授权路径或字节。主进程按下表校验参数和工程内容。

| 通道 | 桥接方法 | 成功结果 |
| --- | --- | --- |
| `project:create:v1` | `createProject()` | 新建空工程并写入最近列表，返回文件名、物种、道具、技能、属性克制表、世界数据、训练家、按编号共用的只读立绘、对象形象、含事件和连接的地图记录、野生遭遇表和工程文档 |
| `project:open:v1` | `openProject()` | 校验并记录最近列表后返回与新建工程相同结构的 `SessionData` |
| `project:open-recent:v1` | `openRecentProject(filePath)` | 仅允许打开主进程最近列表内已登记的 `.rbproj` 路径；文件缺失时自动移除记录并返回 `NOT_FOUND` |
| `project:open-file:v1` | `openDroppedProject(file)` | preload 通过 `webUtils.getPathForFile(file)` 解析拖入文件真实路径，主进程校验 `.rbproj` 后缀、体积与文档结构后打开并写入最近列表 |
| `project:open-pending:v1` | `openPendingProject()` | 消费主进程通过启动参数、`second-instance` 或 `open-file` 队列暂存的 `.rbproj` 路径；无待打开文件时返回 `CANCELED` |
| `project:recent:v1` | `listRecentProjects()` | 返回最多 8 条最近打开的工程记录（路径、文件名、目录与打开时间） |
| `project:remove-recent:v1` | `removeRecentProject(filePath)` | 从最近打开列表移除指定条目并返回更新后的列表 |
| `project:clear-recent:v1` | `clearRecentProjects()` | 清空最近打开列表并返回空数组 |
| `project:space:v1` | `measureRomSpace(document)` | 仅限活动工程。按与导出一致的 `FreeSpace` 分配顺序统计当前文档占用的 ROM 预留区字节数、剩余量、是否超限及各模块分类明细 |
| `project:external-open:v1` | `onExternalProject(listener)` | 主进程向渲染进程发送的单向通知，提示应用通过系统文件关联收到了新的待打开 `.rbproj`，由渲染进程确认未保存状态后调用 `openPendingProject()` |
| `project:prepare-leave:v1` | `prepareProjectLeave({ document, tabs? })` | 新建或切换前传入完整文档；关闭标签时传入上次保存快照合并目标字段后的文档和 `tabs: { count, label }`。与关闭工程共用确认弹窗，但不释放会话。成功返回 `{ name, saved }`，仅写入成功才更新两端快照；标签选择不保存时由渲染进程成组恢复对应字段，取消或失败不关闭标签 |
| `project:close:v1` | `closeProject(unsaved)` | 已保存时传 `null`，有未保存修改时传工程文档并提示保存、不保存或取消。成功后释放活动工程和底版缓存，返回文件名。取消或保存失败时保留会话 |
| `project:save:v1` | `saveProject(document)` | 更新活动工程，返回文件名 |
| `project:save-as:v1` | `saveProjectAs(document)` | 新建副本、切换活动路径并写入最近列表，返回文件名 |
| `project:export:v1` | `exportRom(document)` | 导出到用户选定的 `.gba`，可确认替换已有文件，返回文件名，保留工程状态 |
| `project:script:v1` | `previewScript(request)` | 仅限活动工程。校验 `document`、`map`、`kind`、`slot`，在内存构建导出结果，解析事件脚本或 `address` 指定的跳转目标。单页最多 128 条指令，不落盘、不执行脚本 |
| `project:import-artwork:v1` | `importItemArtwork()` | 选择单个 ZIP，校验并返回文件名和 `artwork`，由当前会话记录一次图标编辑 |
| `project:export-artwork:v1` | `exportItemArtwork(id, artwork)` | 校验道具编号和当前图标，独占创建 ZIP 并返回文件名，保留工程状态 |
| `project:import-pokemon-artwork:v1` | `importPokemonArtwork(id)` | 校验物种编号，按底版帧数解析 ZIP，返回文件名和五个图片或色板字段 |
| `project:export-pokemon-artwork:v1` | `exportPokemonArtwork(id, artwork)` | 校验物种编号、五个字段及长度，使用原图标共享色板，独占创建 ZIP |

## 响应与错误

响应采用 `{ code, data?, message? }`。`OK` 返回数据，`CANCELED` 不改变当前工程。失败码包括 `INVALID_REQUEST`、`BUSY`、`BASE_UNAVAILABLE`、`NO_PROJECT`、`INVALID_EXTENSION`、`INVALID_PROJECT`、`INVALID_ARTWORK`、`EXISTS`、`PROJECT_CHANGED`、`NOT_FOUND` 和 `IO_ERROR`。失败时保留当前工程。若磁盘文件被其他程序改动，可另存为新工程后核对两个版本。

## 图片交换

图标交换使用单个 ZIP，主进程通过 `fflate` 在内存中读写根目录的 `icon.png` 和 `icon.pal`，通过 `fast-png` 编解码 24×24 索引图。导入保留像素索引并使用 PAL 中的 16 色，索引 0 透明。压缩包上限 256 KiB，两个条目各限 64 KiB，缺少或重复任一条目时拒绝替换。

宝可梦使用同一套 ZIP 大小限制、索引校验和重复项检查。根目录包含 `front.png`、`back.png`、`icon.png`、`normal.pal`、`shiny.pal`。帧数及色板分组规则见[使用指南](../guide/pokemon.md#替换和导出宝可梦图片)。替换和还原按一次操作记录，任一块不合法则整包不生效。

## 更新

`shared/ipc/updater.ts` 中的 `UpdateBridge` 只暴露到 preload 的 `RBStudioDesktop.updater`。每个通道校验主窗口 main frame 且不接受参数，渲染层不能指定下载地址、版本号或安装路径。主进程负责读取发布清单、校验安装包及发起系统操作。

| 通道 | 桥接方法 | 作用 |
| --- | --- | --- |
| `updater:state:v1` | `state()` | 返回当前更新状态、运行模式、版本信息、进度和错误码 |
| `updater:check:v1` | `check()` | 检查稳定版本；重复检查或下载期间不会另起任务，出错后可重试 |
| `updater:download:v1` | `download()` | 仅安装版且版本可用时下载，支持取消和重试 |
| `updater:cancel:v1` | `cancel()` | 仅取消进行中的下载，保留已完成内容与当前状态 |
| `updater:install:v1` | `install()` | 仅已下载的安装版可启动 NSIS 安装；渲染层必须先尝试保存工程，保存失败时不得调用 |
| `updater:open-release:v1` | `openRelease()` | 仅便携版发现版本后可打开固定的公开 Releases 页面 |
| `updater:changed:v1` | `onChanged(listener)` | 主进程向渲染层发送状态和下载进度，返回取消订阅函数 |

状态包括 `idle`、`checking`、`current`、`available`、`downloading`、`canceling`、`downloaded`、`installing` 和 `error`。错误码为 `CHECK_FAILED`、`DOWNLOAD_FAILED`、`INSTALL_FAILED`、`OPEN_FAILED`，页面仅接收状态信息。真实更新仅在含 `app-update.yml` 的 Windows 发行版启用，常规开发窗口返回 `disabled`。

[本地模拟更新](../development/README.md#本地模拟更新)使用单独的开发入口。主进程注入 `simulation` 客户端，复用上述通道。模拟下载完成后，`install()` 直接进入 `simulated` 状态，`check()` 可以再次开始模拟。工程保存仍走正常的 `project:save:v1` 通道。
