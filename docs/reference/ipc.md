# Electron 与 IPC 契约

[文档中心](../README.md) · [工程文件格式](project-format.md)

## 进程边界

`shared/ipc/desktop.ts` 定义桥接方法、工程命令、响应和错误码。`desktop/src/services/desktop.ts` 读取预加载脚本公开的 Electron 版本。浏览器预览缺少桥接时显示预览状态。主进程保留文件和系统权限，渲染进程只消费具名能力。

窗口主题通过 `setWindowTheme(theme)` 发送单向通知 `window:theme:v1`。`electron/ipc/window-theme.ts` 仅接受当前窗口主框架发出的 `dark` 或 `light`，忽略无效请求。主进程从窗口配置取色，更新窗口背景和 Windows 标题栏按钮。浏览器预览只应用页面主题。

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

工程 IPC 仅接受当前窗口主框架发出的请求。主进程通过原生对话框取得路径。桥接不接收路径或任意字节，主进程按下表校验参数和工程内容。

| 通道 | 桥接方法 | 成功结果 |
| --- | --- | --- |
| `project:create:v1` | `createProject()` | 新建空工程，返回文件名、物种、道具、技能、属性克制表、世界数据、训练家、按编号共用的只读立绘、对象形象、含事件和连接的地图记录、野生遭遇表和工程文档 |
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

## 响应与错误

响应采用 `{ code, data?, message? }`。`OK` 返回数据，`CANCELED` 不改变当前工程。失败码包括 `INVALID_REQUEST`、`BUSY`、`BASE_UNAVAILABLE`、`NO_PROJECT`、`INVALID_EXTENSION`、`INVALID_PROJECT`、`INVALID_ARTWORK`、`EXISTS`、`PROJECT_CHANGED` 和 `IO_ERROR`。失败时保留当前工程。若磁盘文件被其他程序改动，可另存为新工程后核对两个版本。

## 图片交换

图标交换使用单个 ZIP，主进程通过 `fflate` 在内存中读写根目录的 `icon.png` 和 `icon.pal`，通过 `fast-png` 编解码 24×24 索引图。导入保留像素索引并使用 PAL 中的 16 色，索引 0 透明。压缩包上限 256 KiB，两个条目各限 64 KiB，缺少或重复任一条目时拒绝替换。

宝可梦使用同一套 ZIP 大小限制、索引校验和重复项检查。根目录包含 `front.png`、`back.png`、`icon.png`、`normal.pal`、`shiny.pal`。帧数及色板分组规则见[使用指南](../guide/pokemon.md#替换和导出宝可梦图片)。替换和还原按一次操作记录，任一块不合法则整包不生效。
