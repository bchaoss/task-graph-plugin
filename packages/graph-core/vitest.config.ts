import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'graph-core',
    environment: 'node',
    include: ['test/**/*.test.{js,ts}'],
    clearMocks: true,
  },
})
