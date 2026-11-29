// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

const NO_PHASER_IN_CORE = 'The core never imports Phaser (ADR 0002).';

export default tseslint.config(
  { ignores: ['dist/', '.claude/', 'playwright-report/', 'test-results/', 'src/game/vendor/'] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/core/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'phaser', message: NO_PHASER_IN_CORE }],
          patterns: [{ group: ['phaser/*'], message: NO_PHASER_IN_CORE }],
        },
      ],
    },
  },
  {
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  prettier,
);
