import vue from '@vitejs/plugin-vue'
import { defineProject } from 'vitest/config'

export default defineProject({
  plugins: [vue()],
  test: {
    name: 'renderer-web',
    environment: 'jsdom',
    include: ['tests/**/*.test.{js,ts}'],
    exclude: ['tests/e2e/**'],
    clearMocks: true,
  },
})
