import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [vue()],
  test: {
    environment: 'jsdom',
    clearMocks: true,
    exclude: [...configDefaults.exclude, 'packages/renderer-web/tests/e2e/**'],
  },
})
