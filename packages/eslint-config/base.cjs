const prettierConfig = require('./prettier.cjs')

module.exports = {
  env: {
    node: true,
  },
  parser: '@typescript-eslint/parser',
  extends: [
    'airbnb-base',
    'prettier',
    'plugin:drizzle/all',
    'plugin:@typescript-eslint/strict-type-checked',
    'plugin:@typescript-eslint/stylistic-type-checked',
  ],
  plugins: [
    'import',
    'sort-class-members',
    '@typescript-eslint',
    'prettier',
    'drizzle',
  ],
  settings: {
    'import/resolver': {
      node: {
        extensions: ['.js', '.ts'],
      },
      typescript: {},
    },
  },
  rules: {
    'no-await-in-loop': 'off',
    'arrow-body-style': 0,
    // fastify plugin setup with callbacks is annoying so we always use the await even if we don't await something
    '@typescript-eslint/require-await': 'off',
    // I want to compare strings with enum too to see if it is the enum
    '@typescript-eslint/no-unsafe-enum-comparison': 'off',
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
    // drizzle
    'drizzle/enforce-delete-with-where': [
      'error',
      {
        drizzleObjectName: 'db',
      },
    ],
  },
  overrides: [
    {
      files: ['*.spec.ts', '**/specs/**/*.ts'],
      rules: {
        'import/no-extraneous-dependencies': 'off',
      },
    },
  ],
}
