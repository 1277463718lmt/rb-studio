<template>
  <ElDialog
    :model-value="modelValue"
    title="RB Studio 更新日志"
    width="680px"
    append-to-body
    destroy-on-close
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="changelog-dialog" role="region" aria-label="版本记录" tabindex="0">
      <section>
        <h3>0.9.0 · 公开内测版</h3>
        <dl>
          <dt>工程管理</dt>
          <dd>「文件 → 最近打开」列出最近使用的 8 个工程。启动时自动打开上次使用的工程，也可将 .rbproj 文件拖入窗口。</dd>
          <dt>修改总览</dt>
          <dd>按 <kbd>Ctrl + Shift + M</kbd> 可跨模块查找、定位和还原修改，并查看各模块的 ROM 预留空间占用。</dd>
          <dt>编辑器</dt>
          <dd>新增图鉴资料编辑、技能动画选择和训练家队伍与地图事件之间的双向跳转。野生遭遇表可批量调整等级，并可在同类型表之间复制。</dd>
          <dt>地图编辑</dt>
          <dd>支持绘制图块、编辑碰撞与高度、调整地图连接和事件。按住 Shift 选择多格图块，滚动鼠标滚轮缩放地图。</dd>
          <dt>工作区</dt>
          <dd>双击可保留预览标签，右键菜单可批量关闭标签。切换标签时保留各自的视图和滚动位置。</dd>
          <dt>帮助</dt>
          <dd>新增「使用指南」「更新日志」和「检查更新」。按 <kbd>F1</kbd> 可查阅操作示例、快捷键和常见问题。公开发布的 Windows 安装版支持下载更新并在保存工程后重启。</dd>
          <dt>工程兼容性</dt>
          <dd>支持打开 v1 至 v15 格式的旧工程。保存时升级为 v16，如需保留原文件，请先选择「文件 → 工程另存为」。</dd>
        </dl>
      </section>
      <section>
        <h3>0.1.0 · 框架预览</h3>
        <p>提供 Windows 安装版和便携版。此版本可预览六个模块入口、搜索模块、显示或隐藏侧栏以及恢复面板布局。</p>
      </section>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
defineOptions({ name: "StudioChangelogDialog" })

defineProps<{ modelValue: boolean }>()
defineEmits<{ "update:modelValue": [visible: boolean] }>()
</script>
