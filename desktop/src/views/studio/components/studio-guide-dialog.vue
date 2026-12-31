<template>
  <ElDialog
    :model-value="modelValue"
    title="RB Studio 使用指南"
    width="780px"
    append-to-body
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div class="guide-dialog">
      <nav class="guide-nav" aria-label="使用指南章节">
        <button
          v-for="section in sections"
          :key="section.id"
          type="button"
          class="guide-nav-item"
          :class="{ active: activeSection === section.id }"
          :aria-current="activeSection === section.id ? 'page' : undefined"
          @click="activeSection = section.id"
        >
          <AppIcon :name="section.icon" />
          <span>{{ section.title }}</span>
        </button>
      </nav>

      <div :key="activeSection" class="guide-content" role="region" tabindex="0" aria-labelledby="guide-heading">
        <template v-if="activeSection === 'start'">
          <h3 id="guide-heading">创建工程并导出 ROM</h3>
          <p>本例使用内置的 Run&amp;Bun 1.07 只读底版，将喷火龙的 HP 种族值提高 10 点。</p>
          <ol class="guide-steps">
            <li>
              <strong>新建工程</strong>
              选择「文件 → 新建工程」，指定保存位置和文件名，例如 <code>示例工程.rbproj</code>。
            </li>
            <li>
              <strong>查找宝可梦</strong>
              在左侧选择「宝可梦」，按 <kbd>Ctrl + F</kbd> 搜索「喷火龙」，单击搜索结果。
            </li>
            <li>
              <strong>修改并核对数值</strong>
              在「基础资料」的「种族值」中输入新的 HP 值，按 <kbd>Enter</kbd> 提交。在右侧「属性检查器」中核对原值和新值。
            </li>
            <li>
              <strong>保存工程</strong>
              按 <kbd>Ctrl + S</kbd>。底部状态栏显示「已保存」后，可随时打开工程继续编辑。
            </li>
            <li>
              <strong>导出并验证</strong>
              选择「文件 → 导出 ROM」，指定新的 <code>.gba</code> 文件名。在模拟器中加载该文件，验证修改效果。
            </li>
          </ol>
        </template>

        <template v-else-if="activeSection === 'files'">
          <h3 id="guide-heading">工程文件与 ROM</h3>
          <dl class="guide-files">
            <dt><code>.rbproj</code></dt>
            <dd>工程文件，记录相对底版的修改。需要继续编辑或与使用相同底版的用户共享工程时，请使用此文件。</dd>
            <dt><code>.gba</code></dt>
            <dd>供模拟器加载的 ROM，包含导出时已提交的全部修改。导出后仍需单独保存工程。</dd>
          </dl>
          <h4>打开已有工程</h4>
          <p>选择「文件 → 打开工程」，或将 <code>.rbproj</code> 文件拖入窗口。使用安装版时，也可双击工程文件打开。</p>
          <p>「文件 → 最近打开」最多列出 8 个工程。将指针停在文件名上可查看完整路径。直接启动 RB Studio 时，程序默认打开上次使用的工程。</p>
          <h4>保留原工程并编辑副本</h4>
          <p>首次保存前按 <kbd>Ctrl + Shift + S</kbd>，或选择「文件 → 工程另存为」，指定新的文件名。后续修改会保存到副本，原件仍可用旧版打开。</p>
          <p>首次转换工程格式后，如果曾把训练家队员的个体值设为 0，请在导出前核对并按需重设。</p>
          <h4>切换、关闭工程与退出</h4>
          <p>按 <kbd>Ctrl + K</kbd> 或选择「文件 → 关闭工程」返回欢迎页。新建、打开、关闭工程或退出程序时，如有未保存的修改，可选择「保存」「不保存」或「取消」。保存失败会中止操作。</p>
          <p>选择「不保存」后，如果取消选择文件或切换工程失败，仍会保留当前工程和未保存的修改。</p>
        </template>

        <template v-else-if="activeSection === 'workspace'">
          <h3 id="guide-heading">工作区与修改记录</h3>
          <h4>查找资源</h4>
          <p>在左侧选择模块，按 <kbd>Ctrl + F</kbd> 将光标移至资源管理器的搜索框。搜索范围限于当前模块。例如，在「技能」中输入「拍击」、<code>Pound</code> 或 <code>0001</code> 均可找到同一技能。</p>
          <h4>保留多个标签</h4>
          <p>单击资源可打开斜体显示的预览标签。下次预览会复用该标签。双击资源或标签标题可保留标签，编辑后也会自动保留。</p>
          <p>右键单击标签可批量关闭。标签有未保存修改时，选择「保存」只保存待关闭标签的修改，选择「不保存」恢复到上次保存的状态，选择「取消」保留所有目标标签。共享数据会在关联标签中同步更新。</p>
          <h4>核对或还原修改</h4>
          <p>左侧漏斗可切换「仅看已修改」，点击「重置筛选」可清空搜索和筛选条件。点击编辑区顶部的修改数量，可在右侧查看当前资源的修改明细；点击返回箭头回到属性检查器。要跨模块查找，单击底部状态栏的修改数，在「全工程修改」中按模块、资源或字段筛选。</p>
          <p>单击「定位」可打开对应资源。单击「还原」可将该项恢复为底版值。如需撤销还原操作，关闭总览窗口后按 <kbd>Ctrl + Z</kbd>。</p>
          <h4>恢复工作区布局</h4>
          <p>通过「视图」菜单显示或隐藏「资源管理器」和「属性检查器」。选择「视图 → 重置布局」可同时显示两个面板并恢复默认宽度。</p>
        </template>

        <template v-else-if="activeSection === 'battle'">
          <h3 id="guide-heading">宝可梦与对战</h3>
          <h4>设置物种资料与技能学习方式</h4>
          <p>在「宝可梦 → 基础资料」中调整属性、特性和种族值。单属性物种的两个属性栏应设为相同值。「图鉴资料」用于编辑图鉴条目，「进化」用于设置进化方式、目标和条件。</p>
          <p>在「升级技能」中设置学习等级，再单击「按等级排序」。导出时以表中顺序为准。要调整 TM、HM 或教学技能，请在「可学习技能」中勾选对应项目。</p>
          <h4>替换宝可梦图片</h4>
          <p>单击「导出图片」获取 ZIP 文件。按「ZIP 图片规格」编辑正面图、背面图或队伍图标，保留文件名与目录结构，再单击「替换图片」选择编辑后的 ZIP 文件。</p>
          <h4>修改技能并查看影响范围</h4>
          <p>在「技能 → 战斗参数」中调整威力、命中率、PP 和优先度。展开「可学习宝可梦」查看能学习该技能的物种。更换「战斗动画」只会改变动画来源。</p>
          <h4>配置训练家队伍</h4>
          <p>在「训练家」中选择对手，单击队员卡片可编辑资料。拖拽卡片调整顺序，点击空位的「＋」追加队员，移入卡片后可点击右上角的「×」删除。在「携带技能」的筛选栏中可将「全部技能」切换为「本物种技能表」，这只缩小候选范围，不校验配招。同一训练家编号关联的战斗共用这支队伍。</p>
          <h4>调整属性克制倍率</h4>
          <p>在「克制」中按攻击属性查找行，按防守属性查找列。例如，搜索「火 草」并选择「火 → 草」，即可单独设置火属性攻击草属性时的倍率。</p>
        </template>

        <template v-else-if="activeSection === 'map'">
          <h3 id="guide-heading">地图与野生遭遇</h3>
          <h4>定位地图</h4>
          <p>在「地图」中按 <kbd>Ctrl + F</kbd>，输入地图组号和组内编号。例如，输入 <code>24-9</code> 并按 <kbd>Enter</kbd> 可定位到石之洞窟 B2F。滚动鼠标滚轮可缩放，按住中键拖动可平移。</p>
          <h4>绘制图块与设置通行属性</h4>
          <p>从「图块库」选择图块，按住左键拖动绘制，右键单击可拾取已有图块。切换到「碰撞 / 高度」后，先选择通行状态和高度，再绘制到目标位置。</p>
          <p>共用布局的地图会同步更新。要恢复某个格子的底版图块、碰撞和高度，请使用「还原笔刷」。</p>
          <h4>编辑事件与连接</h4>
          <p>在「地图事件」中选择对象或传送点，单击目标位置后选择「移至选中格」。在「地图连接」中设置方向、偏移和目标地图。双向通行需要分别设置两端的连接。</p>
          <h4>调整野生遭遇</h4>
          <p>在「地图 → 野生遭遇」中选择遭遇类型，逐项设置物种和等级范围。要复用整张表，请复制后粘贴到另一张地图的同类型表。在「遭遇」顶部按有无遭遇选择同区域地图，或用左右箭头切换已配置的地图。在「…」中选择「批量替换物种」或「批量调整等级」。菜单按钮左侧的「还原」会恢复当前地图的全部遭遇。</p>
        </template>

        <template v-else-if="activeSection === 'world'">
          <h3 id="guide-heading">道具、商店与获取方式</h3>
          <h4>修改道具名称与描述</h4>
          <p>在「道具 → 基本信息」中编辑游戏内的名称和描述。编辑描述时，按 <kbd>Enter</kbd> 换行，按 <kbd>Ctrl + Enter</kbd> 提交，按 <kbd>Esc</kbd> 取消本次输入。</p>
          <p>要更换图标，先单击「导出图标」，编辑 ZIP 文件中的 <code>icon.png</code> 和 <code>icon.pal</code>，再通过「替换图标」导入。</p>
          <h4>配置商店商品与售价</h4>
          <p>在「商店」中选择店铺，单击「添加商品」。勾选「连续添加」可依次选择多件道具。使用行末箭头调整商品顺序。</p>
          <p>单击售价可转到「道具」修改价格。所有出售该道具的商店共用同一价格。商品列表旁的「还原」仅恢复当前店铺的商品及顺序。</p>
          <h4>设置定点与游走宝可梦</h4>
          <p>在「定点」中按获取方式选择分组，再为目标位置指定物种。在「游走」中可分别指定各槽位的物种。「全局出现概率」适用于全部游走槽位。</p>
          <h4>配置 NPC 交换</h4>
          <p>在「交换」中选择地点，分别设置「玩家交出」和「玩家获得」的宝可梦。单击中间的交换按钮可对调双方物种。修改后行末显示还原按钮，可一次恢复该行双方；还原和对调均可按一次 Ctrl+Z 撤销。</p>
        </template>

        <template v-else-if="activeSection === 'shortcuts'">
          <h3 id="guide-heading">键盘快捷键</h3>
          <section v-for="group in shortcutGroups" :key="group.title">
            <h4>{{ group.title }}</h4>
            <dl class="guide-shortcuts">
              <div v-for="[label, keys] in group.rows" :key="label" class="guide-shortcut-row">
                <dt>{{ label }}</dt>
                <dd><kbd>{{ keys }}</kbd></dd>
              </div>
            </dl>
          </section>
        </template>

        <template v-else>
          <h3 id="guide-heading">常见问题与故障排除</h3>
          <h4>保存后仍显示「已修改」</h4>
          <p>「已修改」表示当前值与底版不同。标签上的圆点表示尚有修改未保存。确认整个工程是否已保存，请查看底部状态栏。</p>
          <h4>最近打开的工程已移动或删除</h4>
          <p>打开失效记录时，程序会将其从列表移除。若文件已移动，请选择「文件 → 打开工程」，从新位置打开 <code>.rbproj</code> 文件。</p>
          <h4>保存时提示工程已被其他程序修改</h4>
          <p>选择「文件 → 工程另存为」，将当前修改保存到新文件，再核对原工程和副本中的修改记录。</p>
          <h4>导出时提示目标已存在</h4>
          <p>确认后将替换目标 <code>.gba</code> 文件。如需保留原文件，请指定新名称或选择其他目录。继续编辑时请打开对应的 <code>.rbproj</code> 工程。</p>
          <h4>ROM 预留空间已超限</h4>
          <p>按 <kbd>Ctrl + Shift + M</kbd> 查看各模块对 {{ romFreeSpaceCapacity }} 预留空间的占用。优先检查占用较大的图片、技能表或地图事件，精简或还原相关修改，待占用量回到容量范围内再导出。</p>
          <p>种族值、技能威力和道具价格等数值使用原有位置，调整这些数值无法释放预留空间。</p>
        </template>
      </div>
    </div>
  </ElDialog>
</template>

<script setup lang="ts">
import { ref } from "vue"
import { romFreeSpaceCapacity } from "@/utils/change-format"

defineOptions({
  name: "StudioGuideDialog",
})

withDefaults(defineProps<{ modelValue?: boolean }>(), { modelValue: false })
defineEmits<{ "update:modelValue": [visible: boolean] }>()

const activeSection = ref("start")

const sections = [
  { id: "start", title: "快速入门", icon: "project-new" },
  { id: "files", title: "工程文件与 ROM", icon: "project" },
  { id: "workspace", title: "工作区与修改记录", icon: "panel-left" },
  { id: "battle", title: "宝可梦与对战", icon: "pokemon" },
  { id: "map", title: "地图与野生遭遇", icon: "map" },
  { id: "world", title: "道具与获取方式", icon: "shop" },
  { id: "shortcuts", title: "键盘快捷键", icon: "settings" },
  { id: "faq", title: "常见问题", icon: "info" },
]

const shortcutGroups = [
  {
    title: "工程文件",
    rows: [
      ["新建工程", "Ctrl + N"],
      ["打开工程", "Ctrl + O"],
      ["保存工程", "Ctrl + S"],
      ["工程另存为", "Ctrl + Shift + S"],
      ["导出 ROM", "Ctrl + E"],
      ["关闭工程", "Ctrl + K"],
    ],
  },
  {
    title: "编辑与工作区",
    rows: [
      ["撤销上一次工程修改", "Ctrl + Z"],
      ["重做已撤销的修改", "Ctrl + Shift + Z"],
      ["搜索当前资源", "Ctrl + F"],
      ["工程修改总览与空间监控", "Ctrl + Shift + M"],
      ["切换到上次使用的标签", "Ctrl + Tab"],
      ["关闭当前标签", "Ctrl + W"],
    ],
  },
  {
    title: "属性克制表",
    rows: [
      ["移动选中格", "方向键"],
      ["设置倍率为 0", "0"],
      ["设置倍率为 0.5", "5"],
      ["设置倍率为 1", "1"],
      ["设置倍率为 2", "2"],
      ["还原当前格的底版倍率", "R 或 Backspace"],
    ],
  },
  {
    title: "面板分隔条获得焦点时",
    rows: [
      ["向左或向右移动分隔条", "← 或 →"],
      ["恢复面板默认宽度", "Home"],
    ],
  },
] as const
</script>
