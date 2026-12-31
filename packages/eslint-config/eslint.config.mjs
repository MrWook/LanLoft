import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import importPlugin from 'eslint-plugin-import'
import js from '@eslint/js'
import turboPlugin from 'eslint-plugin-turbo'
import sortClassMembers from 'eslint-plugin-sort-class-members'
import tseslint from 'typescript-eslint'
import eslintConfigPrettier from 'eslint-config-prettier/flat'
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended'
import prettierConfig from './prettier.config.mjs'

export default defineConfig([
  globalIgnores([
    '**/node_modules',
    '**/dist',
    'tests/coverage',
    'tests/reports',
    '**/http',
    '**/.turbo',
    '**/migrations',
    '**/.nuxt',
    '**/.idea',
    '**/.output',
    '**/.local',
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  sortClassMembers.configs['flat/recommended'],
  {
    plugins: {
      import: importPlugin,
      turbo: turboPlugin,
    },
    languageOptions: {
      globals: {
        ...globals.node,
      },
      parser: tseslint.parser,
      parserOptions: {
        warnOnUnsupportedTypeScriptVersion: false,
      },
    },
    settings: {
      'import/resolver': {
        typescript: {},
      },
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        {
          allowNumber: true,
          allowNever: true,
        },
      ],
      'no-await-in-loop': 'off',
      // the awaited value goes into a const first, so the condition reads as a plain check and the call stands alone
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'IfStatement > AwaitExpression.test, IfStatement > .test AwaitExpression',
          message:
            'Await into a const before the if, never inside its condition.',
        },
      ],
      'arrow-body-style': 0,
      // fastify plugin setup with callbacks is annoying so we always use the await even if we don't await something
      '@typescript-eslint/require-await': 'off',
      // I want to compare strings with enum too to see if it is the enum
      '@typescript-eslint/no-unsafe-enum-comparison': 'off',
      // the repositories take drizzle transactions in place of the database, and the route specs stub fastify.db with {}
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      // we dont want to set the extension to ts
      'import/extensions': 'off',
      'prettier/prettier': ['error', prettierConfig],
      'prefer-destructuring': [
        'error',
        {
          array: false,
          object: true,
        },
      ],
      'sort-class-members/sort-class-members': [
        2,
        {
          order: [
            '[static-properties]',
            '[static-methods]',
            '[properties]',
            'constructor',
            '[getters]',
            '[everything-else]',
          ],
        },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-expect-error': false,
        },
      ],
      // Disabling eslint rule and enabling typescript specific to support TS features
      'no-useless-constructor': 'off',
      '@typescript-eslint/no-useless-constructor': 'error',
      'no-empty-function': 'off',
      '@typescript-eslint/no-empty-function': 'error',
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
        },
      ],
      'no-shadow': 'off',
      '@typescript-eslint/no-shadow': ['error'],
      'no-return-await': 'off',
      'import/no-extraneous-dependencies': 'off',
      'no-underscore-dangle': 'off', // these happen intentionally
      // TODO temporary disable the strict rule that still has hits in the source, until those are fixed
      '@typescript-eslint/no-unnecessary-condition': 'off',
      '@typescript-eslint/prefer-ts-expect-error': 'off', // disable as it is deprecated in favor of @typescript-eslint/ban-ts-comment
    },
  },
  {
    // A spec knows which of its lookups succeed (mock.calls[0]!, find(...)!), and expect(x).toBeDefined() does not
    // narrow, so a non-null assertion is allowed there
    files: ['**/*.spec.ts', '**/tests/**'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unnecessary-condition': 'error',
    },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  eslintConfigPrettier,
  eslintPluginPrettierRecommended,
])
