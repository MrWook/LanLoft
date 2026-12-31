import { defineConfig, globalIgnores } from 'eslint/config'
import eslintConfig from '@repo/eslint-config/base'

export default defineConfig([
  ...eslintConfig,
  // not part of the TypeScript project, which type-aware linting needs; dist holds the bundle
  globalIgnores(['eslint.config.mjs', 'build.mjs', 'dist/**']),
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
])
