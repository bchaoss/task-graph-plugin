import antfu from '@antfu/eslint-config'

export default antfu({
  ignores: ['dist', '.agents/', 'packages/renderer-web/src/generated/'],
  rules: {
    'no-console': 'warn',
  },
})
