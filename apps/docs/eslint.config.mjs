import { defineConfig, globalIgnores } from 'eslint/config'
import eslintConfig from '@repo/eslint-config/base'

export default defineConfig([
  ...eslintConfig,
  // not part of the TypeScript project, which type-aware linting needs; cache and dist are VitePress's output
  globalIgnores(['eslint.config.mjs', '.vitepress/cache/**', '.vitepress/dist/**']),
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
])
