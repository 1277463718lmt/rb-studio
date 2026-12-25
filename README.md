# <img src="docs/assets/images/logo.svg" width="36" height="36" alt="" /> RB Studio

RB Studio 是面向 Windows 的 Run&Bun 桌面编辑器。可以在同一工程中编辑宝可梦、对战数据和地图，查看关联的野生遭遇与训练家事件。

[使用指南](docs/user-guide.md) · [文档中心](docs/README.md) · [开发与构建](docs/development/README.md) · [分支与版本策略](docs/development/README.md#分支与版本策略) · [更新日志](CHANGELOG.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/workspace/overview-dark.png" />
  <img src="docs/assets/screenshots/workspace/overview-light.png" width="100%" alt="RB Studio 工作区：左侧展开橙华市地图，中央绘制图块，右侧选择画笔" />
</picture>

## 开始使用

1. 启动桌面应用，按 `Ctrl+N` 新建工程，或按 `Ctrl+O` 打开已有的 `.rbproj`。
2. 在左侧选择编辑器，按 `Ctrl+K` 查找资源。右侧检查器列出当前模块相对底版的修改。
3. 按 `Ctrl+S` 保存工程。需要在模拟器中测试时，按 `Ctrl+E` 导出新的 `.gba`。

**保存工程和导出 ROM 是两个独立操作。** 工程只记录相对于 Run&Bun 1.07 只读底版的差异。导出不会覆盖底版，也不会代替保存。请保留 `.rbproj` 以便继续编辑。当前不支持导入任意 ROM。

## 编辑器

| [宝可梦](docs/guide/pokemon.md) | [地图与野生遭遇](docs/guide/map-and-wild.md) |
| :--- | :--- |
| [![喷火龙的基础资料与图片预览](docs/assets/screenshots/pokemon/profile.png)](docs/guide/pokemon.md) | [![102号道路的野生遭遇表](docs/assets/screenshots/wild/overview.png)](docs/guide/map-and-wild.md#野生遭遇) |
| 修改种族值、成长与繁育资料、技能、进化、图鉴及图片。 | 绘制图块、设置通行属性、编辑事件与连接、管理遭遇表。 |
| **[训练家、技能与属性克制](docs/guide/battle.md)** | **[道具、商店与获取方式](docs/guide/world.md)** |
| [![按区域查看训练家和队伍配置](docs/assets/screenshots/trainer/overview.png)](docs/guide/battle.md) | [![道具图标、原值与工程值对照](docs/assets/screenshots/item/overview.png)](docs/guide/world.md) |
| 配置队伍、调整技能参数和攻防倍率，从战斗事件定位训练家。 | 编辑道具及树果、管理商品、配置定点、游走和 NPC 交换。 |

## 本地开发

项目使用 Electron、Vue 3、TypeScript 和 Vite。使用 [`.nvmrc`](.nvmrc) 指定的 Node.js 版本，在仓库根目录执行：

```powershell
npm ci
npm run check
```

自动化检查使用合成数据，不需要 ROM。要启动完整编辑功能或打包，请先将自备的 Run&Bun 1.07 原版放在 `resources/rom/base.gba`，再执行：

```powershell
npm run verify:resources
npm run dev
```

底版不纳入 Git。分发包含底版的构建前，请确认具备相应授权。

更多信息：[项目目录](docs/development/project-structure.md) · [工程规范](docs/development/standards.md) · [工程格式](docs/reference/project-format.md) · [打包与发布](docs/development/README.md#打包)
