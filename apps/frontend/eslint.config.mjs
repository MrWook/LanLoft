import { defineConfig } from 'eslint/config'
import { FlatCompat } from '@eslint/eslintrc'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pluginVue from 'eslint-plugin-vue'
import vueParser from 'vue-eslint-parser'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended'
import compatPlugin from 'eslint-plugin-compat'
import eslintConfig from '@repo/eslint-config/base'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export default defineConfig([
  ...eslintConfig,
  pluginVue.configs['flat/recommended'],
  compatPlugin.configs['flat/recommended'],
  {
    languageOptions: {
      globals: {
        ...globals.browser,
      },
      parser: vueParser,
      parserOptions: {
        parser: tseslint.parser,
        ecmaVersion: 'latest',
        project: true,
        __tsconfigRootDir: __dirname,
        warnOnUnsupportedTypeScriptVersion: false,
        extraFileExtensions: ['.vue'],
      },
    },
    rules: {
      'vue/valid-v-slot': ['error', { allowModifiers: true }],
      // NOTE: this does not seem to work correctly, and should be enabled if it works again
      'vue/valid-v-for': 'off',
    },
  },
  {
    files: [
      '**/pages/**/*.{js,ts,vue}',
      '**/layouts/**/*.{js,ts,vue}',
      '**/app.{js,ts,vue}',
      '**/error.{js,ts,vue}',
      '**/Toast.vue',
      '**/Error.vue',
    ],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
  {
    // Pages and layouts are required to have a single root element if transitions are enabled.
    files: ['**/pages/**/*.{js,ts,vue}', '**/layouts/**/*.{js,ts,vue}'],
    rules: { 'vue/no-multiple-template-root': 'error' },
  },
  eslintConfigPrettier,
  eslintPluginPrettierRecommended,
])
