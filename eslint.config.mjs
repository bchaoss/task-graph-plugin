import antfu from '@antfu/eslint-config';
import autoImports from './.wxt/eslint-auto-imports.mjs';

export default antfu(
  {
    ignores: ['.wxt', '.output', 'dist'],
    rules: {
      'no-console': 'warn',
    },
  },
  autoImports,
);
