import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  root,
  build: {
    lib: {
      entry: 'src/http.ts',
      formats: ['es'],
      fileName: 'http',
    },
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      external: [/^@modelcontextprotocol\//, /^ajv(?:\/|$)/, /^node:/],
    },
  },
})
