# RB Studio 文档中心

[项目首页](../README.md) · [版本发布记录](../RELEASES.md) · [开发日志](../CHANGELOG.md)

首次使用请看[创建工程到导出 ROM](user-guide.md#第一次使用)。已有工程请先看[另存副本与兼容性](user-guide.md#工程文件与兼容性)。从源码运行请看[开发环境与本地启动](development/README.md)。

## 使用软件

| 要做什么 | 操作指南 |
| --- | --- |
| 管理工程、搜索资源、切换标签 | [工作区与工程](user-guide.md) · [常用操作](user-guide.md#常用操作) · [常见问题](user-guide.md#常见问题) |
| 编辑宝可梦 | [基础资料与技能](guide/pokemon.md#基础资料与技能) · [形态与图鉴](guide/pokemon.md#设置形态与图鉴) · [图片替换与导出](guide/pokemon.md#替换和导出宝可梦图片) |
| 编辑地图与野生遭遇 | [浏览地图](guide/map-and-wild.md#浏览地图) · [图块、事件与连接](guide/map-and-wild.md#地图编辑) · [野生遭遇](guide/map-and-wild.md#野生遭遇) |
| 设置对战数据 | [训练家](guide/battle.md#训练家) · [技能](guide/battle.md#编辑技能) · [属性克制](guide/battle.md#编辑属性克制) |
| 编辑道具与获取方式 | [道具与树果](guide/world.md) · [商店、定点、游走和 NPC 交换](guide/world.md#商店与获取方式) |

## 开发与维护

| 文档 | 适用场景 |
| --- | --- |
| [开发、验证与发布](development/README.md) | 安装依赖、启动 Electron、运行检查、打包 Windows 应用 |
| [更新日志维护](development/README.md#更新日志维护) | [未发布的更改](changelogs/unreleased.md) · [记录模板](changelogs/template.md) · [版本明细](../CHANGELOG.md) |
| [1.0.0 发布验收清单](development/release-plan.md) | 核对工程兼容性、编辑与导出、故障恢复、安装与更新 |
| [项目目录与模块边界](development/project-structure.md) | 查找入口、确定代码归属、了解开发脚本 |
| [工程规范](development/standards.md) | 编写 TypeScript 和 Vue、适配主题、管理状态、接入 ROM 功能 |
| [文档维护](development/standards.md#文档维护) | 更新说明、维护链接、[重新生成界面截图](development/README.md#更新文档截图) |

## 技术参考

- [工程文件与 ROM 写入规则](reference/project-format.md)：`.rbproj` 的兼容性、差异字段、共享数据和导出规则。
- [Electron 与 IPC 契约](reference/ipc.md)：主进程权限、桥接方法、请求与响应、错误码和图片交换。
