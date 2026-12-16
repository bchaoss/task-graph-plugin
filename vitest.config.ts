import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      'packages/protocol/vitest.config.ts',
      'packages/graph-core/vitest.config.ts',
      'packages/renderer-web/vitest.config.ts',
    ],
  },
})
