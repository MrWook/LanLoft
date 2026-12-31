import { defineConfig } from 'eslint/config'
import pluginVue from 'eslint-plugin-vue'
import vueParser from 'vue-eslint-parser'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended'
import compatPlugin from 'eslint-plugin-compat'
import eslintConfig from '@repo/eslint-config/base'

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
        tsconfigRootDir: import.meta.dirname,
        warnOnUnsupportedTypeScriptVersion: false,
        extraFileExtensions: ['.vue'],
      },
    },
    rules: {
      'vue/valid-v-slot': ['error', { allowModifiers: true }],
      // NOTE: this does not seem to work correctly, and should be enabled if it works again
      'vue/valid-v-for': 'off',
      // An import that only takes types has to disappear from the bundle: with verbatimModuleSyntax,
      // `import { type A } from` stays as `import {} from`, which loads the module and with a shared schema
      // all of TypeBox
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'inline-type-imports',
          // vi.importActual<typeof import('…')> of the specs
          disallowTypeAnnotations: false,
        },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
    },
  },
  {
    files: [
      '**/pages/**/*.{js,ts,vue}',
      '**/layout/**/*.{js,ts,vue}',
      '**/layouts/**/*.{js,ts,vue}',
      '**/app.{js,ts,vue}',
      '**/error.{js,ts,vue}',
      '**/Toast.vue',
      '**/Error.vue',
    ],
    rules: { 'vue/multi-word-component-names': 'off' },
  },
  {
    // The service worker script has globals of its own, see tsconfig.serviceWorker.json
    files: ['public/push-sw.js'],
    languageOptions: {
      globals: { ...globals.serviceworker },
      parserOptions: { project: './tsconfig.serviceWorker.json' },
    },
  },
  {
    // A spec defines its stubs and hosts next to each other, the rule is meant for .vue files
    files: ['**/*.spec.ts'],
    rules: { 'vue/one-component-per-file': 'off' },
  },
  {
    files: ['**/*.vue'],
    rules: {
      '@typescript-eslint/no-unused-vars': 'off',
      'no-undef': 'off',
    },
  },
  {
    // Pages and layouts are required to have a single root element if transitions are enabled.
    files: ['**/pages/**/*.{js,ts,vue}', '**/layouts/**/*.{js,ts,vue}'],
    rules: { 'vue/no-multiple-template-root': 'error' },
  },
  eslintConfigPrettier,
  eslintPluginPrettierRecommended,
])
