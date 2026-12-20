import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  plugins: [{
    name: 'emit-http-entry-types',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'http.d.ts',
        source: `import type { createMcpHandler } from '@modelcontextprotocol/server'\nexport declare const handler: ReturnType<typeof createMcpHandler>\n`,
      })
    },
  }],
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
