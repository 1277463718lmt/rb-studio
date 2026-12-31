# <img src="docs/assets/images/logo.svg" width="36" height="36" alt="" /> RB Studio

RB Studio 是面向 Windows 的 Run&Bun 桌面编辑器。可以在同一工程中编辑宝可梦、对战数据和地图，查看关联的野生遭遇与训练家事件。

[下载 Windows 安装版](https://github.com/1277463718lmt/rb-studio/releases/latest) · [使用指南](docs/user-guide.md) · [文档中心](docs/README.md) · [版本发布记录](RELEASES.md) · [开发日志](CHANGELOG.md) · [反馈问题](https://github.com/1277463718lmt/rb-studio/issues)

![RB Studio 工作区，左侧展开橙华市地图，中央绘制图块，右侧选择画笔](docs/assets/screenshots/workspace/overview-dark.png)

## 开始使用

1. 启动桌面应用，按 `Ctrl+N` 新建工程，或按 `Ctrl+O` 打开已有的 `.rbproj`。
2. 在左侧选择编辑器，按 `Ctrl+F` 查找资源。右侧检查器列出当前模块相对底版的修改。
3. 按 `Ctrl+S` 保存工程。需要在模拟器中测试时，按 `Ctrl+E` 导出新的 `.gba`。

首次用 1.0.0 打开需要转换的工程时，先按 `Ctrl+Shift+S` 另存副本。用正式版继续编辑副本，保留原件以便回退。[工程文件与兼容性](docs/user-guide.md#工程文件与兼容性)

**保存工程和导出 ROM 是两个独立操作。** 工程只记录相对于 Run&Bun 1.07 只读底版的差异。导出不会覆盖底版，也不会代替保存。请保留 `.rbproj` 以便继续编辑。当前不支持导入任意 ROM。

## 编辑器

| [地图](docs/guide/map-and-wild.md#地图编辑) | [野生遭遇](docs/guide/map-and-wild.md#野生遭遇) |
| :--- | :--- |
| [![102 号道路上的训练家事件与对象属性](docs/assets/screenshots/map/events.png)](docs/assets/screenshots/map/events.png) | [![102 号道路的野生遭遇表与等级范围](docs/assets/screenshots/wild/overview.png)](docs/assets/screenshots/wild/overview.png) |
| 绘制图块，设置通行属性，编辑事件和地图连接。 | 按地点调整遭遇率、物种和等级，支持批量替换。 |

| [宝可梦](docs/guide/pokemon.md) | [训练家](docs/guide/battle.md#训练家) |
| :--- | :--- |
| [![喷火龙的基础资料、种族值与图片预览](docs/assets/screenshots/pokemon/profile.png)](docs/assets/screenshots/pokemon/profile.png) | [![训练家 Calvin 的队伍、个体值与携带技能](docs/assets/screenshots/trainer/overview.png)](docs/assets/screenshots/trainer/overview.png) |
| 编辑种族值、特性、技能学习表、进化、图鉴和图片。 | 配置队伍、个体值与配招，定位关联的地图战斗事件。 |

| [技能](docs/guide/battle.md#编辑技能) | [属性克制](docs/guide/battle.md#编辑属性克制) |
| :--- | :--- |
| [![十万伏特的战斗参数、技能效果与动画来源](docs/assets/screenshots/move/overview.png)](docs/assets/screenshots/move/overview.png) | [![属性克制表中选中火属性攻击草属性的格子](docs/assets/screenshots/type-chart/overview.png)](docs/assets/screenshots/type-chart/overview.png) |
| 调整威力、命中率和技能效果，选用底版技能动画。 | 按攻击和防守属性定位组合，调整倍率并高亮修改。 |

| [道具](docs/guide/world.md#编辑道具属性和图标) | [商店](docs/guide/world.md#商店) |
| :--- | :--- |
| [![精灵球的基本信息、图标预览和道具参数](docs/assets/screenshots/item/overview.png)](docs/assets/screenshots/item/overview.png) | [![水静百货商店的商品列表、售价与排序按钮](docs/assets/screenshots/world/shop.png)](docs/assets/screenshots/world/shop.png) |
| 修改名称、描述、价格和树果产量，替换道具图标。 | 增删商品、调整顺序，点击售价可转到道具编辑器。 |

| [定点宝可梦](docs/guide/world.md#定点游走和交换) | [游走宝可梦](docs/guide/world.md#定点游走和交换) | [NPC 交换](docs/guide/world.md#定点游走和交换) |
| :--- | :--- | :--- |
| [![各类化石复活后获得的宝可梦](docs/assets/screenshots/world/fixed.png)](docs/assets/screenshots/world/fixed.png) | [![游走槽位 0 的物种与编号限制](docs/assets/screenshots/world/roaming.png)](docs/assets/screenshots/world/roaming.png) | [![卡那兹市的 NPC 交换双方](docs/assets/screenshots/world/trade.png)](docs/assets/screenshots/world/trade.png) |
| 按获取方式替换各槽位的宝可梦。 | 设置游走物种与全局出现概率。 | 按地点编辑或对调交换双方的物种。 |

## 本地开发

项目使用 Electron、Vue 3、TypeScript 和 Vite。使用 [`.nvmrc`](.nvmrc) 指定的 Node.js 版本，在仓库根目录执行：

```powershell
npm ci
npm run check
```

仓库包含 Run&Bun 1.07 只读底版 `resources/rom/base.gba`。自动化检查使用合成数据。首次启动桌面端时，先校验底版再启动应用。

```powershell
npm run verify:resources
npm run dev
```

分发包含底版的构建前，请确认具备相应授权。

更多信息：[项目目录](docs/development/project-structure.md) · [工程规范](docs/development/standards.md) · [工程格式](docs/reference/project-format.md) · [打包与发布](docs/development/README.md#打包)
