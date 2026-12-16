import { builtinModules } from "node:module"
import js from "@eslint/js"
import vue from "eslint-plugin-vue"
import tseslint from "typescript-eslint"

const browserGlobals = {
  Blob: "readonly",
  URL: "readonly",
  clearTimeout: "readonly",
  console: "readonly",
  document: "readonly",
  navigator: "readonly",
  requestAnimationFrame: "readonly",
  setTimeout: "readonly",
  window: "readonly",
}

const nodeGlobals = {
  __dirname: "readonly",
  console: "readonly",
  module: "readonly",
  process: "readonly",
  require: "readonly",
  setTimeout: "readonly",
}

const rendererRestrictions = [
  {
    regex: `^(node:|(?:electron|${builtinModules.join("|")})(?:/|$))`,
    message: "Use the desktop service API instead of importing Node.js or Electron in the renderer.",
  },
  {
    regex: "^(@/|(?:\\.\\./)+)views/[^/]+/(?!index\\.vue$)",
    message: "Import another view through its index.vue entry point.",
  },
]

function restrictImports(...patterns) {
  return ["error", { patterns: [...rendererRestrictions, ...patterns] }]
}

const noViews = {
  regex: "^(@/|(?:\\.\\./)+)views(?:/|$)",
  message: "This layer cannot depend on views.",
}

export default [
  {
    ignores: [
      "dist/**",
      "dist-node/**",
      "release/**",
      "coverage/**",
      "node_modules/**",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended.map(config => ({ ...config, files: ["**/*.{ts,cts,vue}"] })),
  ...vue.configs["flat/recommended"],
  {
    files: ["**/*.vue"],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    rules: {
      "comma-spacing": ["error", { before: false, after: true }],
      "eol-last": ["error", "always"],
      "indent": ["error", 2, { SwitchCase: 1 }],
      "key-spacing": ["error", { beforeColon: false, afterColon: true }],
      "keyword-spacing": "error",
      "eqeqeq": ["error", "always"],
      "no-duplicate-imports": "error",
      "no-var": "error",
      "prefer-const": "error",
      "object-curly-spacing": ["error", "always"],
      "quotes": ["error", "double", { avoidEscape: true }],
      "semi": ["error", "never"],
      "space-before-blocks": "error",
      "space-infix-ops": "error",
      "vue/max-attributes-per-line": ["error", {
        singleline: 5,
        multiline: 5,
      }],
      "vue/singleline-html-element-content-newline": "off",
      "vue/component-name-in-template-casing": ["error", "PascalCase"],
      "vue/no-unused-components": "warn",
      "vue/require-prop-types": "error",
      "vue/require-default-prop": "warn",
      "vue/html-indent": ["error", 2],
      "vue/html-self-closing": ["error", {
        html: { void: "always", normal: "never", component: "always" },
        svg: "always",
        math: "always",
      }],
      "vue/no-mutating-props": "error",
      "vue/attributes-order": "warn",
      "vue/no-unused-vars": "warn",
    },
  },
  {
    files: [
      "desktop/src/**/*.{ts,vue}",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: browserGlobals,
    },
    rules: {
      "no-restricted-imports": restrictImports(),
    },
  },
  {
    files: ["desktop/src/{views,components}/**/*.{ts,vue}", "desktop/src/App.vue"],
    rules: {
      "no-restricted-properties": ["error", {
        object: "window",
        property: "RBStudioDesktop",
        message: "Access the desktop bridge through @/services.",
      }],
    },
  },
  {
    files: ["desktop/src/views/**/*.{ts,vue}"],
    rules: {
      "no-restricted-imports": restrictImports({
        regex: "^(?:\\.\\./)+[^./][^/]*/(?:components|composables|style)/",
        message: "Do not import a sibling view's private files.",
      }),
    },
  },
  {
    files: ["desktop/src/{components,services,stores,composables}/**/*.{ts,vue}"],
    rules: {
      "no-restricted-imports": restrictImports(noViews),
    },
  },
  {
    files: ["desktop/src/core/**/*.ts", "shared/**/*.ts"],
    rules: {
      "no-restricted-globals": ["error", "document", "window", "navigator"],
      "no-restricted-imports": restrictImports(noViews, {
        regex: "^(?:vue|@vue|element-plus|(?:@/|(?:\\.\\./)+)(?:components|composables|stores|services))(?:/|$)",
        message: "Keep core logic independent of the UI and application services.",
      }),
    },
  },
  {
    files: [
      "vite.config.ts",
      "eslint.config.mjs",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: {
        ...nodeGlobals,
        URL: "readonly",
      },
    },
  },
  {
    files: [
      "scripts/**/*.cjs",
    ],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: nodeGlobals,
    },
  },
  {
    files: ["electron/preload.cts"],
    rules: { "@typescript-eslint/no-require-imports": ["error", { allowAsImport: true }] },
  },
]
