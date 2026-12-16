import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'protocol',
    environment: 'node',
    include: ['tests/**/*.test.{js,ts}'],
    clearMocks: true,
  },
})
