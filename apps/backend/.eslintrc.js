/** @type {import("eslint").Linter.Config} */
module.exports = {
  root: true,
  extends: ['@repo/eslint-config/base.cjs', 'plugin:drizzle/all'],
  plugins: ['drizzle'],
  parserOptions: {
    project: true,
    __tsconfigRootDir: __dirname,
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
}
