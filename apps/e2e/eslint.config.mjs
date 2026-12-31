import { defineConfig, globalIgnores } from 'eslint/config'
import eslintConfig from '@repo/eslint-config/base'

export default defineConfig([
  ...eslintConfig,
  globalIgnores(['eslint.config.mjs', 'reports', '.auth']),
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
])
