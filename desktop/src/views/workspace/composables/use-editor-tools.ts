import { computed, inject, provide, reactive, type InjectionKey, type Ref } from "vue"

interface EditorTools {
  count: Readonly<Ref<number>>
  compare: Ref<boolean>
  showChanges: () => void
  openOverview: () => void
}

const editorTools: InjectionKey<EditorTools> = Symbol("editor-tools")

export function provideEditorTools(moduleId: () => string, tools: Omit<EditorTools, "compare">): void {
  const comparisons = reactive(new Set<string>())
  const compare = computed({
    get: () => comparisons.has(moduleId()),
    set: (enabled: boolean) => {
      if (enabled) comparisons.add(moduleId())
      else comparisons.delete(moduleId())
    },
  })
  provide(editorTools, { ...tools, compare })
}

export function useEditorTools(): EditorTools {
  const tools = inject(editorTools)
  if (!tools) throw new Error("编辑工具必须在工作区内使用。")
  return tools
}
