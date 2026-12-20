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
        source: 'export declare const handler: (...args: any[]) => any;\\n',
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
