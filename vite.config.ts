import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

const shSyntaxBrowserAdapter = path.resolve(__dirname, 'src/formatters/shSyntaxBrowser.ts')
const shSyntaxBrowserRuntime = 'sh-syntax/vendors/wasm_exec.cjs'

function shSyntaxBrowserCompatibility(): Plugin {
  return {
    name: 'sh-syntax-browser-compatibility',
    enforce: 'pre',
    async resolveId(source, importer) {
      if (source === shSyntaxBrowserRuntime && importer === shSyntaxBrowserAdapter) {
        const resolved = await this.resolve(source, importer, { skipSelf: true })
        return resolved ? { ...resolved, moduleSideEffects: true } : null
      }
      if (source !== 'sh-syntax' || !importer) return null
      const normalizedImporter = importer.replaceAll('\\', '/')
      if (
        !normalizedImporter.includes('/node_modules/')
        || !normalizedImporter.includes('/prettier-plugin-sh/')
      ) return null
      return shSyntaxBrowserAdapter
    },
  }
}

export default defineConfig({
  plugins: [shSyntaxBrowserCompatibility(), react()],
  worker: {
    format: 'es',
    plugins: () => [shSyntaxBrowserCompatibility()],
  },
  optimizeDeps: {
    exclude: ['prettier-plugin-sh'],
  },
  base: './',
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') }
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'esnext',
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        splash: path.resolve(__dirname, 'splash.html')
      }
    }
  },
  server: {
    port: 8917,
    strictPort: true
  }
})
