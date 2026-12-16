import { createApp } from "vue"
import { ElDialog } from "element-plus"
import "element-plus/es/components/dialog/style/css"
import "@/style/index.scss"
import App from "./App.vue"
import registerGlobalComponents from "@/components"
import { initializeTheme } from "@/composables/use-theme"

initializeTheme()
const app = createApp(App)

app.component("ElDialog", ElDialog)
registerGlobalComponents(app)
app.mount("#app")
