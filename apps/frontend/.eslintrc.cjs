const { resolve } = require('node:path')
/** @type {import("eslint").Linter.Config} */
const typescriptEslintPlugin = require('@typescript-eslint/eslint-plugin')

const project = resolve(process.cwd(), 'tsconfig.json')

module.exports = {
  extends: [
    '@repo/eslint-config/base.cjs',
    'plugin:compat/recommended',
    'plugin:vue/vue3-recommended',
    'prettier',
  ],
  plugins: ['vue'],
  // parser and parserOptions.parser is the correct behaviour for vue files https://typescript-eslint.io/troubleshooting/faqs/frameworks#i-am-running-into-errors-when-parsing-typescript-in-my-vue-files
  parser: 'vue-eslint-parser',
  parserOptions: {
    parser: '@typescript-eslint/parser',
    ecmaVersion: 'latest',
    project: true,
    __tsconfigRootDir: __dirname,
    warnOnUnsupportedTypeScriptVersion: false,
    extraFileExtensions: ['.vue'],
  },
  env: {
    browser: true,
  },
  settings: {
    'import/resolver': {
      typescript: {
        project,
      },
    },
  },
  rules: {
    'vue/valid-define-props': 'off',
    'vue/multi-word-component-names': 'off',
    'import/no-extraneous-dependencies': 'off',

    '@typescript-eslint/restrict-template-expressions': [
      'error',
      {
        allowNumber: true,
      },
    ],
  },
  overrides: [
    {
      extends: ['plugin:@typescript-eslint/disable-type-checked'],
      files: ['./**/*.js'],
    },
    {
      files: ['*.vue'],
      rules:
        typescriptEslintPlugin.configs['eslint-recommended'].overrides[0].rules,
    },
    {
      // Pages and layouts are required to have a single root element if transitions are enabled.
      files: ['**/pages/**/*.{js,ts,vue}', '**/layouts/**/*.{js,ts,vue}'],
      rules: { 'vue/no-multiple-template-root': 'error' },
    },
  ],
}
