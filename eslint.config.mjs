// Backend ESLint config — Node + TypeScript + Express.
// Flat config (eslint v9). Pairs with the root .prettierrc.json:
// formatting concerns (quotes, semis, line width) are owned by Prettier
// via `eslint-config-prettier`, so this file focuses on bug-prone
// patterns and TS hygiene. The frontend has its own config in
// `frontend/eslint.config.js`.

import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'frontend/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      // Project conventions. Prefer warnings over errors here so a
      // typo doesn't block CI; bugs (no-unused-vars: error) stay loud.
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'after-used',
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      // We use HttpError + the structured error envelope; raw throws of
      // strings or non-Error objects are a smell.
      '@typescript-eslint/no-throw-literal': 'off',
      'no-throw-literal': 'error',
      // Allow `any` only when annotated with a comment — we already keep
      // a tiny audited set in src/services/ai/ + helpers/buildTestApp.ts.
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
  {
    files: ['src/**/*.test.ts', 'src/__tests__/**/*.ts'],
    rules: {
      // Tests intentionally use `any` to coerce mock shapes; keep the
      // production code tighter than the tests.
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  // Disable any formatting rules from the recommended sets that would
  // fight Prettier. Must be last.
  prettier,
);
