import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    clearMocks: true,
    projects: [
      {
        test: {
          name: 'protocol',
          environment: 'node',
          include: ['packages/protocol/tests/**/*.test.{js,ts}'],
        },
      },
      {
        test: {
          name: 'graph-core',
          environment: 'node',
          include: ['packages/graph-core/test/**/*.test.{js,ts}'],
        },
      },
      {
        plugins: [vue()],
        test: {
          name: 'renderer-web',
          environment: 'jsdom',
          include: ['packages/renderer-web/tests/**/*.test.{js,ts}'],
          exclude: ['packages/renderer-web/tests/e2e/**'],
        },
      },
    ],
  },
})
