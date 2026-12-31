import { defineConfig, globalIgnores } from 'eslint/config'
import { FlatCompat } from '@eslint/eslintrc'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import eslintConfig from '@repo/eslint-config/base'

const __filename = fileURLToPath(import.meta.url)

const __dirname = path.dirname(__filename)

const compat = new FlatCompat({
  baseDirectory: __dirname,
})
export default defineConfig([
  ...eslintConfig,
  // not part of the TypeScript project, which type-aware linting needs
  globalIgnores(['eslint.config.mjs']),
  ...compat.config({
    plugins: ['drizzle'],
    extends: ['plugin:drizzle/recommended'],
  }),
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // drizzle
      'drizzle/enforce-delete-with-where': [
        'error',
        {
          drizzleObjectName: 'db',
        },
      ],
    },
  },
])
